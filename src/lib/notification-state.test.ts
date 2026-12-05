import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getUnreadNotificationIds, markNotificationsSeen } from "./notification-state";

describe("notification read state", () => {
  it("clears viewed notifications and shows later arrivals as unread", () => {
    const firstArrival = [{ id: "first", read: false }];
    assert.deepEqual(getUnreadNotificationIds(firstArrival), ["first"]);

    const viewed = markNotificationsSeen(firstArrival, getUnreadNotificationIds(firstArrival));
    assert.deepEqual(getUnreadNotificationIds(viewed), []);

    const withLaterArrival = [...viewed, { id: "later", read: false }];
    assert.deepEqual(getUnreadNotificationIds(withLaterArrival), ["later"]);
  });
});