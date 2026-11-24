import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(
  new URL("../../drizzle/migrations/0018_owner_cleanup_identity_guard.sql", import.meta.url),
  "utf8",
);
const adminFunctions = readFileSync(new URL("./admin.functions.ts", import.meta.url), "utf8");

describe("platform cleanup owner access", () => {
  it("rejects missing owner identity and grants only signed-in execution", () => {
    assert.match(migration, /is_platform_owner\(auth\.uid\(\)\) IS NOT TRUE/);
    assert.match(
      migration,
      /REVOKE ALL ON FUNCTION public\.admin_clean_platform_data\([^;]+ FROM PUBLIC, anon, authenticated, service_role;/,
    );
    assert.match(
      migration,
      /GRANT EXECUTE ON FUNCTION public\.admin_clean_platform_data\([^;]+ TO authenticated;/,
    );
  });

  it("checks super-admin status and preserves the signed-in caller for cleanup", () => {
    assert.match(adminFunctions, /_user_id:\s*context\.userId[\s\S]*?_role:\s*"super_admin"/);
    assert.match(adminFunctions, /context\.supabase\.rpc\("admin_clean_platform_data"/);
    assert.doesNotMatch(adminFunctions, /supabaseAdmin\.rpc\("admin_clean_platform_data"/);
  });
});