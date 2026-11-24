import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { googleProfileDefaults } from "./google-profile";

const googleUser = {
  app_metadata: { provider: "google" },
  user_metadata: { full_name: "Google Account Name", picture: "https://lh3.googleusercontent.com/account-photo" },
  email: "account@example.com",
};

describe("Google account profile defaults", () => {
  it("imports the Google account name", () => {
    assert.deepEqual(googleProfileDefaults(googleUser, { name: "account", avatar_url: "https://example.com/custom" }), { name: "Google Account Name" });
  });
  it("imports the Google account photo", () => {
    assert.deepEqual(googleProfileDefaults(googleUser, { name: "Custom Name", avatar_url: null }), { avatar_url: "https://lh3.googleusercontent.com/account-photo" });
  });
  it("preserves existing profile edits", () => {
    assert.deepEqual(googleProfileDefaults(googleUser, { name: "Custom Name", avatar_url: "https://example.com/custom" }), {});
  });
  it("does not import unrelated provider metadata", () => {
    assert.deepEqual(googleProfileDefaults({ ...googleUser, app_metadata: { provider: "email" } }, { name: "account", avatar_url: null }), {});
  });
  it("rejects unsafe image URLs", () => {
    assert.deepEqual(googleProfileDefaults({ ...googleUser, user_metadata: { picture: "javascript:alert(1)" } }, { name: "Custom Name", avatar_url: null }), {});
  });
});