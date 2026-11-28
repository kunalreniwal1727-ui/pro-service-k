export function normalizeIndianMobile(digits: string): string | null {
  if (!/^\d{10}$/.test(digits)) return null;
  return `+91${digits}`;
}

export function keepIndianMobileDigits(value: string): string {
  return value.replace(/\D/g, "").slice(0, 10);
}