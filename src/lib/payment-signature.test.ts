import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { verifyStripeSignature } from "./payment-signature.server";

describe("payment webhook signature", () => {
  const secret = "unit-test-only-secret";
  const payload = '{"type":"checkout.session.completed"}';
  const header = (secondsAgo: number) => {
    const timestamp = Math.floor(Date.now() / 1000) - secondsAgo;
    const signature = createHmac("sha256", secret).update(`${timestamp}.${payload}`).digest("hex");
    return `t=${timestamp},v1=${signature}`;
  };
  it("accepts a fresh valid signature", () => {
    assert.equal(verifyStripeSignature(payload, header(0), secret), true);
  });
  it("rejects a replay older than five minutes", () => {
    assert.equal(verifyStripeSignature(payload, header(301), secret), false);
  });
  it("rejects a forged signature", () => {
    assert.equal(verifyStripeSignature(payload, header(0), "different-test-secret"), false);
  });
});