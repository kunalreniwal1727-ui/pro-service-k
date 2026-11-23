import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import type { Database } from "@/integrations/supabase/types";

const url = process.env["SUPABASE_URL"];
const publicKey = process.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
const serviceKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
if (!url || !publicKey || !serviceKey) throw new Error("Configured Cloud credentials are required for live Favorites tests");

function client(key: string) {
  return createClient<Database>(url ?? "", key, {
    auth: { persistSession: false, autoRefreshToken: false },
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
let proUserId = "";
let professionalId = "";
let packageId = "";
let customerCredentials = { email: "", password: "" };

async function updateStatus(id: string, status: Database["public"]["Enums"]["booking_status"]) {
  const { error } = await professional.from("bookings").update({ status }).eq("id", id);
  assert.equal(error, null);
}

async function makeAccount() {
  const email = `favorites-test-${randomUUID()}@example.com`;
  const password = `Test-${randomUUID()}-Aa7!`;
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name: "Favorites verification" } });
  assert.equal(error, null);
  assert.ok(data.user);
  createdUsers.push(data.user.id);
  const account = client(publicKey ?? "");
  const { data: signed, error: signError } = await account.auth.signInWithPassword({ email, password });
  assert.equal(signError, null);
  assert.ok(signed.session);
  return { account, id: data.user.id, email, password };
}

async function createCompletedBooking(date: string, address: string, notes: string, durationMinutes: number) {
  const { data, error } = await customer.rpc("create_reward_booking", { _input: {
    request_id: randomUUID(), professional_id: professionalId, date, time: "10:00", address, notes,
    duration_minutes: durationMinutes,
  } });
  assert.equal(error, null);
  assert.ok(data && typeof data === "object" && !Array.isArray(data));
  const id = data["id"];
  assert.equal(typeof id, "string");
  if (typeof id !== "string") throw new Error("Booking request did not return an ID");
  bookingIds.push(id);

  for (const status of ["accepted", "on_the_way", "arriving", "reached"] as const) {
    await updateStatus(id, status);
  }
  const { data: otp, error: otpError } = await admin.from("booking_otps").select("code").eq("booking_id", id).single();
  assert.equal(otpError, null);
  assert.ok(otp);
  const { error: verifyError } = await professional.rpc("verify_booking_otp", { _booking_id: id, _code: otp.code });
  assert.equal(verifyError, null);
  const { error: completeError } = await professional.from("bookings").update({ status: "completed" }).eq("id", id);
  assert.equal(completeError, null);
  return id;
}

describe("real Favorites and repeat booking access", { concurrency: false }, () => {
  before(async () => {
    const customerAccount = await makeAccount();
    customer = customerAccount.account;
    customerId = customerAccount.id;
    customerCredentials = { email: customerAccount.email, password: customerAccount.password };
    const proAccount = await makeAccount();
    professional = proAccount.account;
    proUserId = proAccount.id;
    const otherAccount = await makeAccount();
    outsider = otherAccount.account;
    const { data: pro, error } = await admin.from("professionals").insert({
      user_id: proUserId,
      name: "Favorites verification professional",
      category: "cleaning",
      city: "Test city",
      rate: 650,
      experience: 3,
      bio: "Temporary verification fixture",
      available: true,
      verification_status: "approved",
    }).select("id").single();
    assert.equal(error, null);
    assert.ok(pro);
    professionalId = pro.id;
    const { data: servicePackage, error: packageError } = await admin.from("service_packages").insert({
      professional_id: professionalId,
      tier: "basic",
      name: "Favorites verification package",
      price: 650,
      duration_minutes: 60,
      description: "Temporary verification fixture",
      includes: [],
      addons: [],
      is_active: true,
    }).select("id").single();
    assert.equal(packageError, null);
    assert.ok(servicePackage);
    packageId = servicePackage.id;
  });

  after(async () => {
    if (process.env["KEEP_FAVORITE_TEST_FIXTURES"] === "1") {
      await mkdir("/tmp/browser/favorites", { recursive: true });
      await writeFile("/tmp/browser/favorites/credentials.json", JSON.stringify({ ...customerCredentials, userId: customerId }), { mode: 0o600 });
      await writeFile("/tmp/browser/favorites/fixture-ids.json", JSON.stringify({ userIds: createdUsers, professionalId, packageId, bookingIds }), { mode: 0o600 });
      return;
    }
    for (const id of bookingIds) await admin.from("bookings").delete().eq("id", id);
    if (packageId) await admin.from("service_packages").delete().eq("id", packageId);
    if (professionalId) await admin.from("professionals").delete().eq("id", professionalId);
    for (const id of createdUsers) {
      const { data: transactions } = await admin.from("reward_transactions").select("id").eq("user_id", id);
      const transactionIds = transactions?.map((item) => item.id) ?? [];
      if (transactionIds.length > 0) await admin.from("reward_allocations").delete().in("transaction_id", transactionIds);
      await admin.from("reward_transactions").delete().eq("user_id", id);
      await admin.from("reward_accounts").delete().eq("user_id", id);
      await admin.from("reward_audit").delete().eq("user_id", id);
      await admin.auth.admin.deleteUser(id);
    }
  });

  it("allows a customer to save one favorite and rejects duplicates", async () => {
    const first = await customer.from("favorites").insert({ customer_id: customerId, professional_id: professionalId });
    assert.equal(first.error, null);
    const duplicate = await customer.from("favorites").insert({ customer_id: customerId, professional_id: professionalId });
    assert.equal(duplicate.error?.code, "23505");
    const { data, error } = await customer.rpc("get_my_favorite_professionals");
    assert.equal(error, null);
    assert.equal(data?.filter((row) => row.professional_id === professionalId).length, 1);
  });

  it("keeps favorites private to their customer, including scoped profile reads", async () => {
    const { data: rows, error } = await outsider.from("favorites").select("professional_id").eq("customer_id", customerId);
    assert.equal(error, null);
    assert.deepEqual(rows, []);
    const removed = await outsider.from("favorites").delete().eq("customer_id", customerId).eq("professional_id", professionalId).select("professional_id");
    assert.deepEqual(removed.data, []);
    const { data: hiddenProfiles, error: hiddenError } = await outsider.rpc("get_my_favorite_professionals");
    assert.equal(hiddenError, null);
    assert.deepEqual(hiddenProfiles, []);
    const { data: stillSaved } = await customer.from("favorites").select("professional_id").eq("professional_id", professionalId);
    assert.equal(stillSaved?.length, 1);
  });

  it("keeps a saved favorite after signing out and back in", async () => {
    const { error: signOutError } = await customer.auth.signOut();
    assert.equal(signOutError, null);
    const { error: signInError } = await customer.auth.signInWithPassword(customerCredentials);
    assert.equal(signInError, null);
    const { data, error } = await customer.rpc("get_my_favorite_professionals");
    assert.equal(error, null);
    assert.ok(data?.some((row) => row.professional_id === professionalId));
  });

  it("does not let guests read or create Favorites", async () => {
    const read = await guest.from("favorites").select("professional_id");
    assert.equal(read.error, null);
    assert.deepEqual(read.data, []);
    const write = await guest.from("favorites").insert({ customer_id: customerId, professional_id: professionalId });
    assert.ok(write.error);
  });

  it("shows current verification and suspension state only to the customer who saved the pro", async () => {
    await admin.from("professionals").update({ verification_status: "rejected", available: false }).eq("id", professionalId);
    const { data, error } = await customer.rpc("get_my_favorite_professionals");
    assert.equal(error, null);
    assert.equal(data?.find((row) => row.professional_id === professionalId)?.verification_status, "rejected");
    assert.equal(data?.find((row) => row.professional_id === professionalId)?.available, false);
    await admin.from("professionals").update({ verification_status: "approved", available: true }).eq("id", professionalId);
  });

  it("hides suspended professionals and packages from public discovery but keeps saved status visible", async () => {
    const { error: suspendError } = await admin.from("profiles").update({ suspended: true }).eq("id", proUserId);
    assert.equal(suspendError, null);
    try {
      const { data: publicPro, error: publicError } = await guest.from("professionals").select("id").eq("id", professionalId);
      assert.equal(publicError, null);
      assert.deepEqual(publicPro, []);
      const { data: publicPackages, error: publicPackagesError } = await guest.from("service_packages").select("id").eq("id", packageId);
      assert.equal(publicPackagesError, null);
      assert.deepEqual(publicPackages, []);
      const { data: favoriteRows, error: favoritesError } = await customer.rpc("get_my_favorite_professionals");
      assert.equal(favoritesError, null);
      assert.equal(favoriteRows?.find((row) => row.professional_id === professionalId)?.account_suspended, true);
    } finally {
      const { error } = await admin.from("profiles").update({ suspended: false }).eq("id", proUserId);
      assert.equal(error, null);
    }
  });

  it("rejects a new booking when the professional’s account is suspended", async () => {
    const { error: suspendError } = await admin.from("profiles").update({ suspended: true }).eq("id", proUserId);
    assert.equal(suspendError, null);
    try {
      const { error } = await customer.rpc("create_reward_booking", { _input: {
        request_id: randomUUID(), professional_id: professionalId, date: "2030-01-01", time: "10:00",
        address: "Test address", duration_minutes: 60,
      } });
      assert.match(error?.message ?? "", /available verified professional/i);
    } finally {
      const { error } = await admin.from("profiles").update({ suspended: false }).eq("id", proUserId);
      assert.equal(error, null);
    }
  });

  it("returns only the latest completed service and current professional pricing for rebooking", async () => {
    const olderBookingId = await createCompletedBooking("2026-12-28", "Old service address", "Old service notes", 60);
    const latestBookingId = await createCompletedBooking("2026-12-29", "Current service address", "Current service notes", 120);
    const { error: priceError } = await admin.from("professionals").update({ rate: 725 }).eq("id", professionalId);
    assert.equal(priceError, null);
    const { data, error } = await customer.rpc("get_my_repeat_professionals");
    assert.equal(error, null);
    assert.equal(data?.length, 1);
    assert.equal(data?.[0]?.last_booking_id, latestBookingId);
    assert.equal(data?.[0]?.last_booking_address, "Current service address");
    assert.equal(data?.[0]?.last_booking_notes, "Current service notes");
    assert.equal(data?.[0]?.last_duration_minutes, 120);
    assert.equal(Number(data?.[0]?.rate), 725);
    const outsiderHistory = await outsider.rpc("get_my_repeat_professionals");
    assert.equal(outsiderHistory.error, null);
    assert.deepEqual(outsiderHistory.data, []);
    assert.notEqual(olderBookingId, latestBookingId);
  });

  it("exposes retention totals only to the professional and never a customer list", async () => {
    const { data, error } = await professional.rpc("get_professional_retention_stats", { _professional_id: professionalId });
    assert.equal(error, null);
    assert.ok(data && typeof data === "object" && !Array.isArray(data));
    assert.equal(data["favorite_count"], 1);
    assert.equal(data["repeat_customer_count"], 1);
    assert.equal(data["completed_repeat_bookings"], 1);
    const denied = await outsider.rpc("get_professional_retention_stats", { _professional_id: professionalId });
    assert.match(denied.error?.message ?? "", /Not authorized/);
  });

  it("lets the customer remove their own favorite", async () => {
    const { error } = await customer.from("favorites").delete().eq("customer_id", customerId).eq("professional_id", professionalId);
    assert.equal(error, null);
    const { data } = await customer.rpc("get_my_favorite_professionals");
    assert.equal(data?.some((row) => row.professional_id === professionalId), false);
  });
});