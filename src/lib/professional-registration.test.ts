import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { keepIndianMobileDigits, normalizeIndianMobile } from "./professional-registration";

const permissionsMigration = readFileSync(
  new URL("../../drizzle/migrations/0025_lock_professional_profile_writes.sql", import.meta.url),
  "utf8",
);
const submissionMigration = readFileSync(
  new URL("../../drizzle/migrations/0026_correct_professional_mobile_validation.sql", import.meta.url),
  "utf8",
);
const adminLimitMigration = readFileSync(
  new URL("../../drizzle/migrations/0027_limit_professional_verification_decisions.sql", import.meta.url),
  "utf8",
);

describe("professional registration safeguards", () => {
  it("accepts exactly ten mobile digits and adds the +91 country code", () => {
    assert.equal(normalizeIndianMobile("9876543210"), "+919876543210");
    assert.equal(normalizeIndianMobile("987654321"), null);
    assert.equal(normalizeIndianMobile("98765432100"), null);
  });

  it("limits editable professional columns and reserves verification decisions for the owner", () => {
    assert.match(permissionsMigration, /REVOKE ALL ON TABLE public\.professionals FROM anon, authenticated/);
    assert.match(
      permissionsMigration,
      /GRANT UPDATE \(name, category, city, phone, experience, rate, working_radius_km, bio, photo_url\)[\s\S]*?TO authenticated/,
    );
    assert.match(
      permissionsMigration,
      /admin_decide_professional_verification[\s\S]*?is_platform_owner\(v_actor\) IS NOT TRUE/,
    );
    assert.match(submissionMigration, /auth\.uid\(\)/);
    assert.match(submissionMigration, /phone_confirmed_at/);
    assert.match(submissionMigration, /WHERE public\.professionals\.verification_status IN \('rejected', 'resubmit'\)/);
    assert.match(adminLimitMigration, /enforce_admin_action_limit\('admin_decide_professional_verification'\)/);
  });

  it("keeps typed mobile input to ten digits", () => {
    assert.equal(keepIndianMobileDigits("98a765-43210"), "9876543210");
  });
});