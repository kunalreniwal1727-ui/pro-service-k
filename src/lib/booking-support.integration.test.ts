import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";

const url = process.env["SUPABASE_URL"];
const publicKey = process.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
const serviceKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
if (!url || !publicKey || !serviceKey) throw new Error("Configured Cloud credentials are required for live booking support tests");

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
let professionalUserId = "";
let professionalId = "";
let bookingId = "";
let caseId = "";
let caseCreatedAt = "";
let evidencePath = "";
let superAdminIds: string[] = [];
let supportCategory: Database["public"]["Enums"]["dispute_category"] = "incorrect_service";

type TestAccount = { client: SupabaseClient<Database>; id: string };

async function makeAccount(name: string): Promise<TestAccount> {
  const email = `support-test-${randomUUID()}@example.com`;
  const password = `Test-${randomUUID()}-Aa7!`;
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name } });
  assert.equal(error, null);
  assert.ok(data.user);
  createdUsers.push(data.user.id);
  const account = client(publicKey ?? "");
  const { data: session, error: signInError } = await account.auth.signInWithPassword({ email, password });
  assert.equal(signInError, null);
  assert.ok(session.session);
  return { client: account, id: data.user.id };
}

function readJsonString(value: Json | null, key: string) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const result = value[key];
  return typeof result === "string" ? result : null;
}

async function setBookingStatus(status: Database["public"]["Enums"]["booking_status"]) {
  const { error } = await professional.from("bookings").update({ status }).eq("id", bookingId);
  assert.equal(error, null);
}

async function createCompletedBooking() {
  const { data, error } = await customer.rpc("create_reward_booking", { _input: {
    request_id: randomUUID(),
    professional_id: professionalId,
    date: "2030-01-15",
    time: "10:00",
    address: "Temporary support verification address",
    notes: "Temporary support-flow test",
    duration_minutes: 60,
  } });
  assert.equal(error, null);
  bookingId = readJsonString(data, "id") ?? "";
  assert.ok(bookingId);
  bookingIds.push(bookingId);

  for (const status of ["accepted", "on_the_way", "arriving", "reached"] as const) await setBookingStatus(status);
  const { data: otp, error: otpError } = await admin.from("booking_otps").select("code").eq("booking_id", bookingId).single();
  assert.equal(otpError, null);
  assert.ok(otp);
  const { error: verifyError } = await professional.rpc("verify_booking_otp", { _booking_id: bookingId, _code: otp.code });
  assert.equal(verifyError, null);
  await setBookingStatus("started");
  await setBookingStatus("completed");
}

describe("booking history and support protection", { concurrency: false }, () => {
  before(async () => {
    const customerAccount = await makeAccount("Support verification customer");
    customer = customerAccount.client;
    customerId = customerAccount.id;
    const professionalAccount = await makeAccount("Support verification professional");
    professional = professionalAccount.client;
    professionalUserId = professionalAccount.id;
    outsider = (await makeAccount("Support verification outsider")).client;

    const { data: professionalRow, error } = await admin.from("professionals").insert({
      user_id: professionalUserId,
      name: "Support verification professional",
      category: "cleaning",
      city: "Test city",
      rate: 650,
      experience: 4,
      bio: "Temporary support-flow fixture",
      available: true,
      verification_status: "approved",
    }).select("id").single();
    assert.equal(error, null);
    assert.ok(professionalRow);
    professionalId = professionalRow.id;

    const { data: admins, error: adminReadError } = await admin
      .from("user_roles")
      .select("user_id")
      .eq("role", "super_admin");
    assert.equal(adminReadError, null);
    superAdminIds = (admins ?? []).map((row) => row.user_id);

    const { data: storedSettings, error: settingsError } = await admin.from("booking_protection_settings")
      .select("issue_categories")
      .eq("id", true)
      .maybeSingle();
    assert.equal(settingsError, null);
    const issueCategories = storedSettings?.issue_categories ?? ["no_show", "poor_quality", "incorrect_service", "fake_behavior", "wrong_pricing", "abuse", "payment_issue", "spam_fraud", "booking_problem", "other"];
    const availableCategories: Database["public"]["Enums"]["dispute_category"][] = [
      "no_show", "poor_quality", "incorrect_service", "fake_behavior", "wrong_pricing", "abuse", "payment_issue", "spam_fraud", "booking_problem", "other",
    ];
    const selectedCategory = availableCategories.find((value) => issueCategories.includes(value));
    assert.ok(selectedCategory);
    supportCategory = selectedCategory;

    await createCompletedBooking();
  });

  after(async () => {
    if (caseId) {
      if (superAdminIds.length > 0 && caseCreatedAt) {
        const { data: adminNotices } = await admin.from("notifications")
          .select("id")
          .in("user_id", superAdminIds)
          .eq("title", "New booking support case")
          .eq("body", "A booking support case is ready for review.")
          .eq("created_at", caseCreatedAt);
        const ids = (adminNotices ?? []).map((notice) => notice.id);
        if (ids.length > 0) await admin.from("notifications").delete().in("id", ids);
      }
      await admin.from("dispute_timeline").delete().eq("dispute_id", caseId);
      await admin.from("disputes").delete().eq("id", caseId);
    }
    if (evidencePath) await admin.storage.from("dispute-evidence").remove([evidencePath]);
    for (const id of bookingIds) await admin.from("bookings").delete().eq("id", id);
    if (professionalId) await admin.from("professionals").delete().eq("id", professionalId);
    for (const id of createdUsers) {
      await admin.from("notifications").delete().eq("user_id", id);
      const { data: transactions } = await admin.from("reward_transactions").select("id").eq("user_id", id);
      const transactionIds = (transactions ?? []).map((item) => item.id);
      if (transactionIds.length > 0) await admin.from("reward_allocations").delete().in("transaction_id", transactionIds);
      await admin.from("reward_transactions").delete().eq("user_id", id);
      await admin.from("reward_accounts").delete().eq("user_id", id);
      await admin.from("reward_audit").delete().eq("user_id", id);
      await admin.auth.admin.deleteUser(id);
    }
  });

  it("records completion time and booking lifecycle events without guessing old dates", async () => {
    const { data: booking, error } = await customer.from("bookings").select("completed_at,status").eq("id", bookingId).single();
    assert.equal(error, null);
    assert.equal(booking?.status, "completed");
    assert.ok(booking?.completed_at);

    const { data: events, error: eventError } = await customer.from("booking_events")
      .select("event_type,new_status")
      .eq("booking_id", bookingId)
      .order("created_at");
    assert.equal(eventError, null);
    assert.ok(events?.some((event) => event.event_type === "booking_created"));
    assert.ok(events?.some((event) => event.event_type === "status_changed" && event.new_status === "completed"));

    const { data: config, error: configError } = await admin.from("booking_protection_settings")
      .select("enabled,eligible_categories,support_window_days")
      .eq("id", true)
      .maybeSingle();
    assert.equal(configError, null);
    const expectedWindow = config?.support_window_days ?? 7;
    const expectedEligible = (config?.enabled ?? true) && (config?.eligible_categories ?? ["cleaning"]).includes("cleaning");
    const { data: protection, error: protectionError } = await customer.rpc("get_my_booking_protection", { _booking_ids: [bookingId] });
    assert.equal(protectionError, null);
    assert.equal(protection?.[0]?.eligible, expectedEligible);
    assert.ok(protection?.[0]?.window_ends_at);
    const exactWindow = Date.parse(booking.completed_at) + expectedWindow * 24 * 60 * 60 * 1000;
    assert.ok(Math.abs(Date.parse(protection?.[0]?.window_ends_at ?? "") - exactWindow) < 5000);

    const { data: otherEvents, error: privateEventsError } = await outsider.from("booking_events").select("id").eq("booking_id", bookingId);
    assert.equal(privateEventsError, null);
    assert.deepEqual(otherEvents, []);
  });

  it("keeps expired protection labels off while still allowing a general booking report", async () => {
    const { data: config } = await admin.from("booking_protection_settings")
      .select("support_window_days")
      .eq("id", true)
      .maybeSingle();
    const days = config?.support_window_days ?? 7;
    const expiredAt = new Date(Date.now() - (days + 2) * 24 * 60 * 60 * 1000).toISOString();
    const { error: backdateError } = await admin.from("bookings").update({ completed_at: expiredAt }).eq("id", bookingId);
    assert.equal(backdateError, null);
    const { data: protection, error } = await customer.rpc("get_my_booking_protection", { _booking_ids: [bookingId] });
    assert.equal(error, null);
    assert.equal(protection?.[0]?.eligible, false);
  });

  it("stores an idempotent support case and keeps photos private", async () => {
    const requestId = randomUUID();
    evidencePath = `${customerId}/${requestId}/${randomUUID()}.png`;
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jx4kAAAAASUVORK5CYII=", "base64");
    const { error: uploadError } = await customer.storage.from("dispute-evidence").upload(evidencePath, png, { contentType: "image/png" });
    assert.equal(uploadError, null);

    const submitted = await customer.rpc("submit_booking_support_case", {
      _request_id: requestId,
      _booking_id: bookingId,
      _category: supportCategory,
      _description: "The temporary test report checks a booking issue.",
      _evidence_paths: [evidencePath],
    });
    assert.equal(submitted.error, null);
    caseId = readJsonString(submitted.data, "id") ?? "";
    assert.ok(caseId);
    assert.equal(readJsonString(submitted.data, "reference"), `PSC-${caseId.replaceAll("-", "").toUpperCase()}`);
    assert.equal(typeof submitted.data === "object" && submitted.data !== null && !Array.isArray(submitted.data) ? submitted.data["created"] : null, true);
    const { data: storedCase, error: caseError } = await admin.from("disputes").select("created_at,evidence_urls").eq("id", caseId).single();
    assert.equal(caseError, null);
    assert.deepEqual(storedCase?.evidence_urls, [evidencePath]);
    caseCreatedAt = storedCase?.created_at ?? "";
    const { data: proNotice, error: noticeError } = await admin.from("notifications")
      .select("id")
      .eq("user_id", professionalUserId)
      .eq("title", "Booking support case opened");
    assert.equal(noticeError, null);
    assert.ok((proNotice ?? []).length > 0);

    const retry = await customer.rpc("submit_booking_support_case", {
      _request_id: requestId,
      _booking_id: bookingId,
      _category: supportCategory,
      _description: "The temporary test report checks a booking issue.",
      _evidence_paths: [evidencePath],
    });
    assert.equal(retry.error, null);
    assert.equal(readJsonString(retry.data, "id"), caseId);
    assert.equal(typeof retry.data === "object" && retry.data !== null && !Array.isArray(retry.data) ? retry.data["created"] : null, false);

    const { data: ownCase, error: ownCaseError } = await customer.from("disputes").select("id").eq("id", caseId);
    assert.equal(ownCaseError, null);
    assert.equal(ownCase?.length, 1);
    const { data: proCase, error: proCaseError } = await professional.from("disputes").select("id").eq("id", caseId);
    assert.equal(proCaseError, null);
    assert.equal(proCase?.length, 1);
    const { data: hiddenCase, error: hiddenCaseError } = await outsider.from("disputes").select("id").eq("id", caseId);
    assert.equal(hiddenCaseError, null);
    assert.deepEqual(hiddenCase, []);

    const { data: ownLink, error: ownLinkError } = await customer.storage.from("dispute-evidence").createSignedUrl(evidencePath, 60);
    assert.equal(ownLinkError, null);
    assert.ok(ownLink?.signedUrl);
    const { data: outsiderLink, error: outsiderLinkError } = await outsider.storage.from("dispute-evidence").createSignedUrl(evidencePath, 60);
    assert.ok(outsiderLinkError || !outsiderLink?.signedUrl);
  });

  it("allows only booking parties to reply and hides internal case notes", async () => {
    assert.ok(caseId);
    const { error: outsiderReplyError } = await outsider.rpc("reply_booking_support_case", { _case_id: caseId, _message: "Unauthorized test reply" });
    assert.ok(outsiderReplyError);
    const { error: proReplyError } = await professional.rpc("reply_booking_support_case", { _case_id: caseId, _message: "The professional response is recorded for review." });
    assert.equal(proReplyError, null);
    const { data: customerNotice, error: customerNoticeError } = await admin.from("notifications").select("id").eq("user_id", customerId).eq("title", "Booking support case updated");
    assert.equal(customerNoticeError, null);
    assert.ok((customerNotice ?? []).length > 0);

    const { error: hiddenInsertError } = await admin.from("dispute_timeline").insert({
      dispute_id: caseId,
      actor_id: professionalUserId,
      action: "internal_note",
      note: "Temporary internal-only visibility fixture",
      customer_visible: false,
    });
    assert.equal(hiddenInsertError, null);
    const { data: timeline, error: timelineError } = await customer.from("dispute_timeline")
      .select("action,note,customer_visible")
      .eq("dispute_id", caseId);
    assert.equal(timelineError, null);
    assert.ok(timeline?.some((event) => event.note === "The professional response is recorded for review."));
    assert.ok(timeline?.every((event) => event.customer_visible));
    assert.ok(timeline?.every((event) => event.note !== "Temporary internal-only visibility fixture"));

    const { data: outsiderTimeline, error: outsiderTimelineError } = await outsider.from("dispute_timeline").select("id").eq("dispute_id", caseId);
    assert.equal(outsiderTimelineError, null);
    assert.deepEqual(outsiderTimeline, []);
  });

  it("blocks forged case writes and owner-only settings or management calls", async () => {
    const outsiderSubmission = await outsider.rpc("submit_booking_support_case", {
      _request_id: randomUUID(),
      _booking_id: bookingId,
      _category: supportCategory,
      _description: "An outsider must not report this booking.",
      _evidence_paths: [],
    });
    assert.ok(outsiderSubmission.error);

    const directCaseInsert = await customer.from("disputes").insert({
      booking_id: bookingId,
      reporter_id: customerId,
      reported_user_id: professionalUserId,
      category: supportCategory,
      description: "Direct inserts must use the validated support function.",
    });
    assert.ok(directCaseInsert.error);
    const directInternalNote = await customer.from("dispute_timeline").insert({
      dispute_id: caseId,
      actor_id: customerId,
      action: "internal_note",
      note: "A party cannot create internal notes.",
      customer_visible: false,
    });
    assert.ok(directInternalNote.error);

    const { data: settings, error: settingsError } = await customer.rpc("get_booking_protection_settings");
    assert.ok(settingsError);
    assert.equal(settings, null);
    const { error: saveSettingsError } = await customer.rpc("save_booking_protection_settings", { _input: {} });
    assert.ok(saveSettingsError);
    const { error: manageError } = await customer.rpc("admin_manage_support_case", {
      _case_id: caseId,
      _status: "under_review",
      _priority: "medium",
      _customer_update: "",
      _internal_note: "",
      _resolution: "",
    });
    assert.ok(manageError);
  });
});