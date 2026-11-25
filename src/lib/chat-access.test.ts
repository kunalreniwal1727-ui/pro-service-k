import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { canAccessBookingChat } from "./types";

const migration = readFileSync(
  new URL("../../drizzle/migrations/0019_restrict_chat_to_accepted_bookings.sql", import.meta.url),
  "utf8",
);

describe("booking chat access", () => {
  it("allows accepted and active bookings", () => {
    for (const status of ["accepted", "confirmed", "on_the_way", "arriving", "reached", "started", "in_progress"]) {
      assert.equal(canAccessBookingChat(status), true, `${status} must allow chat`);
    }
  });

  it("preserves chat access for completed bookings", () => {
    assert.equal(canAccessBookingChat("completed"), true);
  });

  it("blocks pending, rejected, cancelled, and unknown statuses", () => {
    for (const status of ["pending", "rejected", "cancelled", "unknown", null]) {
      assert.equal(canAccessBookingChat(status), false, `${String(status)} must not allow chat`);
    }
  });

  it("enforces assigned-booking status in database access and rejects pre-booking chat", () => {
    assert.match(migration, /auth\.uid\(\) = b\.customer_id OR auth\.uid\(\) = p\.user_id/);
    assert.match(migration, /b\.status::text IN \([\s\S]*?'accepted'[\s\S]*?'completed'/);
    assert.match(migration, /IF _booking_id IS NULL THEN[\s\S]*?RAISE EXCEPTION/);
    assert.match(migration, /CREATE POLICY "Conversation participants read messages"[\s\S]*?can_access_booking_chat\(conversation_id\)/);
    assert.match(migration, /CREATE POLICY "Chat participants read private attachments"[\s\S]*?can_access_booking_chat/);
  });
});