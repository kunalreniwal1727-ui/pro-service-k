import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

const url = process.env["VITE_SUPABASE_URL"];
const key = process.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
if (!url || !key) throw new Error("Cloud configuration required");
const guest = createClient<Database>(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { fetch: (input, init) => {
    const headers = new Headers(init?.headers);
    if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
    headers.set("apikey", key);
    return fetch(input, { ...init, headers });
  } },
});
const id = "00000000-0000-0000-0000-000000000000";
const migration = readFileSync(new URL("../../drizzle/migrations/0021_harden_admin_permissions_and_account_fields.sql", import.meta.url), "utf8");

describe("Admin backend security", () => {
  it("missing owner identity is false, never null", async () => {
    const { data, error } = await guest.rpc("is_platform_owner", { _user_id: id });
    assert.equal(error, null);
    assert.equal(data, false);
  });
  for (const [name, args] of [
    ["approve_verification_request", { _id: id }],
    ["reject_verification_request", { _id: id, _reason: "Security check" }],
    ["admin_set_demo_account", { _user_id: id, _is_demo: true }],
    ["admin_delete_demo_account", { _user_id: id }],
    ["admin_clean_platform_data", { _delete_users: false, _delete_professionals: false, _delete_bookings: false, _delete_reviews: false, _delete_disputes: false, _delete_messages: false }],
  ] as const) {
    it(`guests cannot execute ${name}`, async () => {
      const { data, error } = await guest.rpc(name, args);
      assert.equal(data, null);
      assert.equal(error?.code, "42501");
    });
  }
  for (const table of ["profiles", "user_roles", "bookings", "messages", "verification_requests", "reward_accounts", "admin_security_audit", "admin_action_limits"] as const) {
    it(`guests cannot read private ${table}`, async () => {
      const { data, error } = await guest.from(table).select("*");
      assert.ok(error?.code === "42501" || (error === null && Array.isArray(data) && data.length === 0));
    });
  }
  it("customers cannot change suspension or demo flags", () => {
    assert.match(migration, /NEW\.suspended IS DISTINCT FROM OLD\.suspended/);
    assert.match(migration, /NEW\.is_demo IS DISTINCT FROM OLD\.is_demo/);
  });
  it("professionals cannot approve themselves or forge ratings", () => {
    assert.match(migration, /NEW\.rating IS DISTINCT FROM OLD\.rating/);
    assert.match(migration, /OLD\.verification_status IN \('rejected','resubmit'\) AND NEW\.verification_status='pending'/);
    assert.match(migration, /Only owner can decide verification/);
  });
  it("ordinary users cannot submit reviewed verification requests", () => {
    assert.match(migration, /NEW\.status <> 'pending' OR NEW\.reviewed_by IS NOT NULL OR NEW\.reviewed_at IS NOT NULL/);
  });
});