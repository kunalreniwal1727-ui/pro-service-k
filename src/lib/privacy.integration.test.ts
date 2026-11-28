import { describe, it as test } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

// Runs against the configured Cloud project; reads only and never logs credentials or user data.
const url = process.env["VITE_SUPABASE_URL"];
const key = process.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
if (!url || !key) throw new Error("Cloud configuration is required for privacy integration tests");
const guest = createClient<Database>(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const injectedSession = process.env["LOVABLE_BROWSER_SUPABASE_SESSION_JSON"];

describe("marketplace privacy", () => {
  test("guests cannot read private profiles", async () => {
    const { data, error } = await guest.from("profiles").select("id, email, phone, address");
    assert.equal(data, null);
    assert.equal(error?.code, "42501");
  });

  test("guests can load public professional cards without contact details", async () => {
    const { data, error } = await guest
      .from("professionals")
      .select("id, is_online, quick_service_enabled")
      .limit(1);
    assert.equal(error, null);
    assert.ok(data && data.length > 0);

    const { data: privateFields, error: privateError } = await guest
      .from("professionals")
      .select("phone, address")
      .limit(1);
    assert.equal(privateFields, null);
    assert.equal(privateError?.code, "42501");
  });

  test("guests cannot read precise professional live locations", async () => {
    const { data, error } = await guest
      .from("professional_live_locations")
      .select("professional_id, latitude, longitude");
    assert.equal(data, null);
    assert.equal(error?.code, "42501");
  });

  for (const bucket of ["avatars", "pros", "review-photos"]) {
    test(`guests cannot enumerate ${bucket} files`, async () => {
      const { data, error } = await guest.storage.from(bucket).list();
      assert.equal(error, null);
      assert.deepEqual(data, []);
    });
  }

  test("guests cannot request booking customer phone numbers", async () => {
    const { data, error } = await guest.rpc("get_booking_customer_contacts", {
      _professional_id: "00000000-0000-0000-0000-000000000000",
    });
    assert.equal(data, null);
    assert.equal(error?.code, "42501");
  });

  test("guest reviews belong to approved professionals and expose only reviewer identity", async () => {
    const { data: reviews, error } = await guest.from("reviews").select("professional_id");
    assert.equal(error, null);
    // Real existing reviews are required so this is not an empty-state-only test.
    assert.ok(reviews && reviews.length > 0);
    for (const review of reviews ?? []) {
      const { data: pro, error: proError } = await guest.from("professionals")
        .select("verification_status").eq("id", review.professional_id).single();
      assert.equal(proError, null);
      assert.equal(pro?.verification_status, "approved");
      const { data: authors, error: authorError } = await guest.rpc("get_review_authors", {
        _professional_id: review.professional_id,
      });
      assert.equal(authorError, null);
      assert.ok(authors && authors.length > 0);
      for (const author of authors ?? []) {
        assert.deepEqual(Object.keys(author).sort(), ["avatar_url", "id", "name"]);
      }
    }
  });

  test("guest packages are active and belong to approved professionals", async () => {
    const { data, error } = await guest.from("service_packages").select("is_active, professional_id");
    assert.equal(error, null);
    // Check the effective policy even when the marketplace has no packages yet.
    const { data: hidden, error: hiddenError } = await guest.from("service_packages")
      .select("id").eq("is_active", false);
    assert.equal(hiddenError, null);
    assert.deepEqual(hidden, []);
    for (const item of data ?? []) {
      assert.equal(item.is_active, true);
      const { data: pro, error: proError } = await guest.from("professionals")
        .select("verification_status").eq("id", item.professional_id).single();
      assert.equal(proError, null);
      assert.equal(pro?.verification_status, "approved");
    }
  });
});

describe("signed-in profile privacy", { skip: !injectedSession }, () => {
  test("account holders can read their own profile but not unrelated private profiles", async () => {
    const session = JSON.parse(injectedSession ?? "null") as {
      access_token: string;
      user: { id: string };
    } | null;
    assert.ok(session?.access_token && session.user.id);
    const account = createClient<Database>(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${session.access_token}` } },
    });
    const { data: own, error } = await account.from("profiles").select("id")
      .eq("id", session.user.id).single();
    assert.equal(error, null);
    assert.equal(own?.id, session.user.id);
    const { data: roles, error: roleError } = await account.from("user_roles")
      .select("role").eq("user_id", session.user.id);
    assert.equal(roleError, null);
    const owner = roles?.some((role) => role.role === "super_admin") ?? false;
    const { data: others, error: otherError } = await account.from("profiles")
      .select("id").neq("id", session.user.id);
    assert.equal(otherError, null);
    if (!owner) assert.deepEqual(others, []);
    const { data: ownerCheck, error: ownerError } = await account.rpc("is_platform_owner", {
      _user_id: session.user.id,
    });
    assert.equal(ownerError, null);
    assert.equal(ownerCheck, owner);
  });

  test("unassigned accounts cannot request another professional's customer contacts", async () => {
    const session = JSON.parse(injectedSession ?? "null") as {
      access_token: string;
      user: { id: string };
    } | null;
    assert.ok(session?.access_token && session.user.id);
    const account = createClient<Database>(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${session.access_token}` } },
    });
    const { data: pros, error } = await account.from("professionals")
      .select("id, user_id").neq("user_id", session.user.id).limit(1);
    assert.equal(error, null);
    const otherPro = pros?.[0];
    assert.ok(otherPro);
    const { data: roles, error: roleError } = await account.from("user_roles")
      .select("role").eq("user_id", session.user.id);
    assert.equal(roleError, null);
    const { data: contacts, error: contactError } = await account.rpc("get_booking_customer_contacts", {
      _professional_id: otherPro.id,
    });
    assert.equal(contactError, null);
    if (!roles?.some((role) => role.role === "super_admin")) assert.deepEqual(contacts, []);
    for (const contact of contacts ?? []) {
      assert.deepEqual(Object.keys(contact).sort(), ["avatar_url", "id", "name", "phone"]);
    }
  });
});