export function normalizeIndianMobile(digits: string): string | null {
  if (!/^\d{10}$/.test(digits)) return null;
  return `+91${digits}`;
}

export type ProfessionalPhoneStatus = "invalid" | "unverified" | "verified";

export function getProfessionalPhoneStatus(
  digits: string,
  phoneVerified: boolean,
): ProfessionalPhoneStatus {
  if (!normalizeIndianMobile(digits)) return "invalid";
  return phoneVerified ? "verified" : "unverified";
}

export function canSubmitProfessionalApplication(phoneDigits: string): boolean {
  return getProfessionalPhoneStatus(phoneDigits, false) !== "invalid";
}

export function keepIndianMobileDigits(value: string): string {
  return value.replace(/\D/g, "").slice(0, 10);
}