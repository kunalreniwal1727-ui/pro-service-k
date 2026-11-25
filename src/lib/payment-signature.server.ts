import { createHmac, timingSafeEqual } from "node:crypto";

export function verifyStripeSignature(payload: string, header: string | null, secret: string): boolean {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(",").map((part) => {
    const [key, value] = part.split("=");
    return [key?.trim() ?? "", value?.trim() ?? ""];
  }));
  const timestampText = parts["t"];
  const signature = parts["v1"];
  if (!timestampText || !signature) return false;
  const timestamp = Number(timestampText);
  if (!Number.isFinite(timestamp) || Math.abs(Date.now() / 1000 - timestamp) > 300) return false;
  const expected = createHmac("sha256", secret).update(`${timestampText}.${payload}`).digest("hex");
  try {
    const actual = Buffer.from(signature, "hex");
    const expectedBytes = Buffer.from(expected, "hex");
    return actual.length === expectedBytes.length && timingSafeEqual(actual, expectedBytes);
  } catch {
    return false;
  }
}