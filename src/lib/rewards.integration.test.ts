import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import type { Database } from "@/integrations/supabase/types";
import { rewardIsAvailable } from "./rewards";

const url = process.env["SUPABASE_URL"];
const publicKey = process.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
const serviceKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
if (!url || !publicKey || !serviceKey) throw new Error("Configured Cloud credentials are required for live rewards tests");
function client(key: string) {
  return createClient<Database>(url ?? "", key, { auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => {
      const headers = new Headers(init?.headers);
      if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
      headers.set("apikey", key);
      return fetch(input, { ...init, headers });
    } },
  });
}
const admin = client(serviceKey);
const guest = client(publicKey);
const createdUsers: string[] = [];
const bookingIds: string[] = [];
let customer: SupabaseClient<Database>;
let professional: SupabaseClient<Database>;
let outsider: SupabaseClient<Database>;
let customerId = "";
let proId = "";
let completedId = "";
let redeemedId = "";
let initialConfig: Database["public"]["Tables"]["reward_config"]["Row"] | null = null;

async function makeAccount() {
  const email = `loyalty-test-${randomUUID()}@example.com`;
  const password = `Test-${randomUUID()}-aA7!`;
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name: "Rewards verification" } });
  assert.equal(error, null); assert.ok(data.user);
  createdUsers.push(data.user.id);
  const account = client(publicKey ?? "");
  const { data: signed, error: signError } = await account.auth.signInWithPassword({ email, password });
  assert.equal(signError, null); assert.ok(signed.session);
  return { account, id: data.user.id, session: signed.session };
}
async function booking(optionId?: string, requestId = randomUUID()) {
  const { data, error } = await customer.rpc("create_reward_booking", { _input: {
    professional_id: proId, request_id: requestId, date: "2026-12-21", time: "10:00", address: "Rewards test address", duration_minutes: 120,
    ...(optionId ? { option_id: optionId } : {}),
  } });
  if (error) return { data: null, error };
  assert.ok(data && typeof data === "object" && !Array.isArray(data));
  const id = data["id"];
  assert.equal(typeof id, "string");
  if (typeof id !== "string") throw new Error("Missing booking ID");
  if (!bookingIds.includes(id)) bookingIds.push(id);
  return { data: { id, price: Number(data["price"]), discount: Number(data["discount"]) }, error: null };
}
async function balance() {
  const { data, error } = await customer.rpc("get_my_rewards");
  assert.equal(error, null);
  assert.ok(data && typeof data === "object" && !Array.isArray(data));
  const account = data["account"];
  assert.ok(account && typeof account === "object" && !Array.isArray(account));
  return Number(account["balance"]);
}
async function updateStatus(id: string, status: Database["public"]["Enums"]["booking_status"]) {
  const { error } = await professional.from("bookings").update({ status }).eq("id", id);
  assert.equal(error, null);
}

async function completeBooking(id: string) {
  for (const status of ["accepted", "on_the_way", "arriving", "reached"] as const) await updateStatus(id, status);
  const { data: otp, error } = await admin.from("booking_otps").select("code").eq("booking_id", id).single();
  assert.equal(error, null); assert.ok(otp);
  const verified = await professional.rpc("verify_booking_otp", { _booking_id: id, _code: otp.code }); assert.equal(verified.error, null);
  await updateStatus(id, "completed");
}

describe("real rewards rules", { concurrency: false }, () => {
  before(async () => {
    const { data, error } = await admin.from("reward_config").select("*").eq("id", true).maybeSingle();
    assert.equal(error, null); initialConfig = data;
    // Tests never alter live reward rules. Concrete default assertions intentionally fail if defaults changed.
    const { data: defaults } = await admin.rpc("loyalty_settings");
    assert.ok(defaults && typeof defaults === "object" && !Array.isArray(defaults));
    assert.equal(defaults["points_per_unit"], 10); assert.equal(Number(defaults["unit_value"]), 100);
    const c = await makeAccount(); customer = c.account; customerId = c.id;
    const p = await makeAccount(); professional = p.account;
    const o = await makeAccount(); outsider = o.account;
    const { data: pro, error: proError } = await admin.from("professionals").insert({
      user_id: p.id, name: "Rewards verification professional", category: "cleaning", city: "Test city", rate: 1000, experience: 1,
      bio: "Temporary verification fixture", available: true, verification_status: "approved",
    }).select("id").single();
    assert.equal(proError, null); assert.ok(pro); proId = pro.id;
    if (process.env["KEEP_REWARD_TEST_FIXTURES"] === "1") {
      await mkdir("/tmp/browser/rewards", { recursive: true });
      // Local-only sessions, never logged or committed. Used to verify real signed-in screens.
      await writeFile("/tmp/browser/rewards/customer-session.json", JSON.stringify(c.session), { mode: 0o600 });
      await writeFile("/tmp/browser/rewards/pro-session.json", JSON.stringify(p.session), { mode: 0o600 });
      await writeFile("/tmp/browser/rewards/fixture-ids.json", JSON.stringify({ userIds: createdUsers, proId, bookingIds }));
    }
  });
  after(async () => {
    if (process.env["KEEP_REWARD_TEST_FIXTURES"] === "1") {
      await writeFile("/tmp/browser/rewards/fixture-ids.json", JSON.stringify({ userIds: createdUsers, proId, bookingIds }));
      return;
    }
    for (const id of bookingIds) await admin.from("bookings").delete().eq("id", id);
    if (proId) await admin.from("professionals").delete().eq("id", proId);
    for (const id of createdUsers) {
      await admin.from("reward_allocations").delete().in("transaction_id", (await admin.from("reward_transactions").select("id").eq("user_id", id)).data?.map(t => t.id) ?? []);
      await admin.from("reward_transactions").delete().eq("user_id", id);
      await admin.from("reward_accounts").delete().eq("user_id", id);
      await admin.from("reward_audit").delete().eq("user_id", id);
      await admin.auth.admin.deleteUser(id);
    }
    const { data: finalConfig } = await admin.from("reward_config").select("*").eq("id", true).maybeSingle();
    assert.deepEqual(finalConfig, initialConfig);
  });
  it("redemption options are 100→₹10, 250→₹30, 500→₹60", async () => {
    const { data } = await customer.rpc("loyalty_settings");
    assert.ok(data && typeof data === "object" && !Array.isArray(data));
    assert.deepEqual(data["options"], [{ id: "reward100", points: 100, discount: 10 }, { id: "reward250", points: 250, discount: 30 }, { id: "reward500", points: 500, discount: 60 }]);
  });
  it("pending bookings earn zero points", async () => {
    const result = await booking(); assert.equal(result.error, null); assert.ok(result.data); completedId = result.data.id;
    assert.equal(await balance(), 0);
  });
  it("insufficient points roll back both redemption and booking", async () => {
    const result = await booking("reward100"); assert.ok(result.error); assert.match(result.error.message, /Insufficient points/);
    assert.equal(await balance(), 0);
  });
  it("customers cannot forge completion or price", async () => {
    const completion = await customer.from("bookings").update({ status: "completed" }).eq("id", completedId);
    assert.match(completion.error?.message ?? "", /Customers can only cancel/);
    const price = await customer.from("bookings").update({ price: 1 }).eq("id", completedId);
    assert.match(price.error?.message ?? "", /immutable/);
  });
  it("completed services earn 10 points per ₹100 excluding ₹100 platform fee", async () => {
    await completeBooking(completedId); assert.equal(await balance(), 190);
  });
  it("repeating completed status cannot award twice", async () => {
    await updateStatus(completedId, "completed"); assert.equal(await balance(), 190);
    const { count, error } = await admin.from("reward_transactions").select("id", { count: "exact", head: true }).eq("booking_id", completedId).eq("kind", "earn");
    assert.equal(error, null); assert.equal(count, 1);
  });
  it("100 points apply exactly ₹10 off before booking confirmation", async () => {
    const result = await booking("reward100"); assert.equal(result.error, null); assert.ok(result.data); redeemedId = result.data.id;
    assert.equal(result.data.discount, 10); assert.equal(result.data.price, 1990); assert.equal(await balance(), 90);
  });
  it("retrying the same booking cannot redeem twice", async () => {
    const key = randomUUID();
    const first = await booking(undefined, key); const second = await booking(undefined, key);
    assert.equal(first.error, null); assert.equal(second.error, null); assert.equal(first.data?.id, second.data?.id); assert.equal(await balance(), 90);
  });
  it("cancellation restores redeemed points only once", async () => {
    const result = await customer.from("bookings").update({ status: "cancelled" }).eq("id", redeemedId); assert.equal(result.error, null); assert.equal(await balance(), 190);
    await customer.from("bookings").update({ status: "cancelled" }).eq("id", redeemedId); assert.equal(await balance(), 190);
  });
  it("rejected bookings earn no points", async () => {
    const result = await booking(); assert.ok(result.data); await updateStatus(result.data.id, "rejected"); assert.equal(await balance(), 190);
  });
  it("self-booking is rejected", async () => {
    const { error } = await professional.rpc("create_reward_booking", { _input: { professional_id: proId, request_id: randomUUID(), date: "2026-12-21", time: "10:00", address: "Test", duration_minutes: 60 } });
    assert.match(error?.message ?? "", /other than yourself/);
  });
  it("discounts cannot exceed the booking amount", () => {
    assert.equal(rewardIsAvailable({ id: "reward100", points: 100, discount: 10 }, 100, 9), false);
  });
  it("unrelated customers cannot read or change another reward wallet", async () => {
    const { data, error } = await outsider.from("reward_accounts").select("balance").eq("user_id", customerId); assert.equal(error, null); assert.deepEqual(data, []);
    const updated = await outsider.from("reward_accounts").update({ balance: 99999 }).eq("user_id", customerId).select("user_id");
    assert.deepEqual(updated.data, []); assert.equal(await balance(), 190);
  });
  it("regular customers and guests cannot use Admin controls", async () => {
    const denied = await customer.rpc("admin_rewards", { _action: "adjust", _input: { user_id: customerId, points: 500, reason: "Unauthorized test" } }); assert.match(denied.error?.message ?? "", /platform owner/);
    const guestDenied = await guest.rpc("admin_rewards", { _action: "overview" }); assert.ok(guestDenied.error);
    const privateWallet = await guest.rpc("get_my_rewards"); assert.ok(privateWallet.error);
  });
  it("refund reverses the completed booking points without a negative balance", async () => {
    const { error } = await admin.from("bookings").update({ reward_refunded_amount: 2000 }).eq("id", completedId);
    assert.equal(error, null); assert.equal(await balance(), 0);
  });
  it("simultaneous redemptions cannot overspend a 300-point wallet", async () => {
    const credit = await admin.from("reward_transactions").insert({ user_id: customerId, kind: "adjust", points: 300, remaining_points: 300, reason: "Temporary concurrency test" });
    assert.equal(credit.error, null);
    const funding = await admin.from("reward_accounts").update({ balance: 300 }).eq("user_id", customerId); assert.equal(funding.error, null);
    const results = await Promise.all([booking("reward250"), booking("reward250")]);
    assert.equal(results.filter(r => r.error === null).length, 1);
    assert.equal(await balance(), 50);
    const success = results.find(r => r.data)?.data; assert.ok(success);
    const cancelled = await customer.from("bookings").update({ status: "cancelled" }).eq("id", success.id); assert.equal(cancelled.error, null); assert.equal(await balance(), 300);
  });
  it("expiry removes remaining points once and never makes a balance negative", async () => {
    const { error } = await admin.from("reward_transactions").update({ expires_at: "2020-01-01T00:00:00Z" }).eq("user_id", customerId).gt("remaining_points", 0);
    assert.equal(error, null); assert.equal(await balance(), 0); assert.equal(await balance(), 0);
    const { count } = await admin.from("reward_transactions").select("id", { head: true, count: "exact" }).eq("user_id", customerId).eq("kind", "expire"); assert.equal(count, 1);
  });
  it("suspicious reward accounts cannot earn points", async () => {
    const { error } = await admin.from("reward_accounts").update({ suspended: true }).eq("user_id", customerId); assert.equal(error, null);
    const result = await booking(); assert.ok(result.data); await completeBooking(result.data.id); assert.equal(await balance(), 0);
    const restored = await admin.from("reward_accounts").update({ suspended: false }).eq("user_id", customerId); assert.equal(restored.error, null);
  });
  it("partial refunds before completion are excluded from eligible service value", async () => {
    const result = await booking(); assert.ok(result.data);
    const { error } = await admin.from("bookings").update({ reward_refunded_amount: 100 }).eq("id", result.data.id); assert.equal(error, null);
    await completeBooking(result.data.id); assert.equal(await balance(), 180);
  });
  it("history pagination preserves ownership restrictions", async () => {
    const own = await customer.rpc("get_reward_history", { _user_id: customerId, _offset: 0 }); assert.equal(own.error, null);
    const denied = await outsider.rpc("get_reward_history", { _user_id: customerId, _offset: 0 }); assert.match(denied.error?.message ?? "", /Not authorized/);
  });
});