import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(
  new URL("../../drizzle/migrations/0020_mark_and_remove_demo_accounts.sql", import.meta.url),
  "utf8",
);
const adminFunctions = readFileSync(new URL("./admin.functions.ts", import.meta.url), "utf8");
const usersRoute = readFileSync(new URL("../routes/_authenticated/admin.users.tsx", import.meta.url), "utf8");

describe("Admin demo-account controls", () => {
  it("defaults accounts to non-demo and restricts marking to Admin roles", () => {
    assert.match(migration, /ADD COLUMN is_demo boolean NOT NULL DEFAULT false/);
    assert.match(migration, /admin_set_demo_account[\s\S]*?has_role\(auth\.uid\(\), 'admin'/);
    assert.match(migration, /Admin accounts cannot be marked as demo/);
  });

  it("only removes explicitly marked accounts and protects Admin roles", () => {
    assert.match(migration, /WHERE id = _user_id AND is_demo IS TRUE[\s\S]*?FOR UPDATE/);
    assert.match(migration, /role IN \('admin'::public\.app_role, 'super_admin'::public\.app_role\)[\s\S]*?Admin accounts cannot be removed/);
    assert.match(migration, /DELETE FROM auth\.users WHERE id = _user_id/);
  });

  it("shows deletion only for marked accounts and calls the protected server action", () => {
    assert.match(usersRoute, /u\.is_demo &&/);
    assert.match(usersRoute, /role === "admin" \|\| role === "super_admin"/);
    assert.match(usersRoute, /Delete demo/);
    assert.match(adminFunctions, /context\.supabase\.rpc\("admin_delete_demo_account"/);
    assert.match(adminFunctions, /supabaseAdmin\.storage[\s\S]*?\.from\(bucket\)[\s\S]*?\.remove\(paths\)/);
  });
});