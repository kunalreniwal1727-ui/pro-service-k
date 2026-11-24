import { describe, it as test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

const url = process.env["VITE_SUPABASE_URL"];
const key = process.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
if (!url || !key) throw new Error("Cloud configuration is required");
const guest = createClient<Database>(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const migration = readFileSync(
  new URL("../../drizzle/migrations/0016_restrict_reward_configuration_access.sql", import.meta.url),
  "utf8",
);

describe("reward configuration security (read-only, no accounts created)", () => {
  test("guests cannot read full reward configuration records", async () => {
    const { data, error } = await guest.from("reward_config").select("*");
    assert.equal(data, null);
    assert.equal(error?.code, "42501");
  });

  test("public reward settings expose exactly the six necessary customer fields", async () => {
    const { data, error } = await guest.rpc("loyalty_settings");
    assert.equal(error, null);
    assert.ok(data && typeof data === "object" && !Array.isArray(data));
    assert.deepEqual(Object.keys(data).sort(), [
      "enabled", "expiry_days", "options", "points_per_unit", "restore_on_cancel", "unit_value",
    ]);
  });

  test("unauthorized visitors cannot access the rewards administration function", async () => {
    const { data, error } = await guest.rpc("admin_rewards", { _action: "overview" });
    assert.equal(data, null);
    assert.equal(error?.code, "42501");
  });

  test("the migration replaces unrestricted signed-up access with owner-scoped RLS", () => {
    assert.match(migration, /ENABLE ROW LEVEL SECURITY/);
    assert.match(migration, /DROP POLICY IF EXISTS reward_config_read/);
    assert.match(migration, /FOR SELECT TO authenticated USING \(public\.is_platform_owner\(auth\.uid\(\)\)\)/);
    assert.doesNotMatch(migration, /USING\s*\(true\)/i);
  });

  test("direct customer writes are revoked so edits retain the audited owner path", () => {
    assert.match(migration, /REVOKE ALL ON TABLE public\.reward_config FROM PUBLIC, anon, authenticated/);
    assert.match(migration, /GRANT SELECT ON TABLE public\.reward_config TO authenticated/);
    assert.doesNotMatch(migration, /GRANT\s+(?:ALL|INSERT|UPDATE|DELETE).*reward_config TO authenticated/i);
  });
});