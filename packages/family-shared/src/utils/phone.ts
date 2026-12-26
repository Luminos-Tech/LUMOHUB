export const PHONE_PATTERN = /^\+?[0-9\s()-]{6,20}$/;

export function hasValidPhoneDigits(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  return digits.length >= 6 && digits.length <= 15;
}

export function sanitizeTelHref(phone: string | null | undefined): string | undefined {
  const raw = phone?.trim() ?? "";
  if (!PHONE_PATTERN.test(raw)) return undefined;
  const digits = raw.replace(/[^0-9+]/g, "");
  return /^\+?[0-9]{6,20}$/.test(digits) ? `tel:${digits}` : undefined;
}
