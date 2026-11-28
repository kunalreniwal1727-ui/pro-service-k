import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  canSubmitProfessionalApplication,
  getProfessionalPhoneStatus,
  keepIndianMobileDigits,
  normalizeIndianMobile,
} from "./professional-registration";

const permissionsMigration = readFileSync(
  new URL("../../drizzle/migrations/0025_lock_professional_profile_writes.sql", import.meta.url),
  "utf8",
);
const submissionMigration = readFileSync(
  new URL("../../drizzle/migrations/0028_allow_unverified_professional_phone.sql", import.meta.url),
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

  it("allows a valid unverified number while keeping its status truthful", () => {
    assert.equal(canSubmitProfessionalApplication("9876543210"), true);
    assert.equal(canSubmitProfessionalApplication("987654321"), false);
    assert.equal(getProfessionalPhoneStatus("9876543210", false), "unverified");
    assert.equal(getProfessionalPhoneStatus("9876543210", true), "verified");
    assert.equal(getProfessionalPhoneStatus("987654321", false), "invalid");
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
    assert.match(submissionMigration, /NOT coalesce\(public\.is_valid_indian_mobile\(p_phone\), false\)/);
    assert.match(submissionMigration, /phone_verified_at/);
    assert.match(submissionMigration, /v_phone_confirmed_at IS NOT NULL AND v_verified_phone IS NOT DISTINCT FROM NEW\.phone/);
    assert.match(submissionMigration, /NEW\.phone_verified_at := NULL/);
    assert.doesNotMatch(submissionMigration, /Verify this mobile number before submitting the application/);
    assert.doesNotMatch(submissionMigration, /GRANT .*phone_verified_at/);
    assert.match(submissionMigration, /REVOKE ALL ON FUNCTION public\.submit_professional_application[\s\S]*FROM PUBLIC, anon/);
    assert.match(submissionMigration, /p_id_document_path !~ \('\^' \|\| v_actor::text \|\| '\/id-/);
    assert.match(submissionMigration, /WHERE public\.professionals\.verification_status IN \('rejected', 'resubmit'\)/);
    assert.match(adminLimitMigration, /enforce_admin_action_limit\('admin_decide_professional_verification'\)/);
  });

  it("keeps typed mobile input to ten digits", () => {
    assert.equal(keepIndianMobileDigits("98a765-43210"), "9876543210");
  });
});