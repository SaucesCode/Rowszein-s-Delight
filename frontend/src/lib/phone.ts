/**
 * Philippine mobile number helpers for a locked +63 prefix input.
 * A Philippine mobile number is 11 local digits (09XX XXX XXXX) = +63 followed by 10 digits (9XX XXX XXXX).
 */

/**
 * Extracts the subscriber digits that follow the locked +63 prefix.
 * - Strips all non-digits.
 * - Strips a pasted +63 / 63 country code prefix.
 * - Drops a leading 0 once followed by 9 (so typing/pasting an 11-digit 09XX... number becomes 9XX...).
 * - Caps subscriber digits at 10 (exact 11-digit PH mobile length after +63).
 */
export function extractPhSubscriber(raw: string): string {
  let digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("63") && (digits.length > 2 && digits[2] === "9" || digits.length > 10)) {
    digits = digits.slice(2);
  }
  if (digits.startsWith("09")) {
    digits = digits.slice(1);
  }
  if (digits.startsWith("0")) {
    return digits.slice(0, 11);
  }
  return digits.slice(0, 10);
}

/** Formats subscriber digits for display next to +63: "917 123 4567". */
export function formatPhSubscriber(digits: string): string {
  if (!digits) return "";
  if (digits.startsWith("0")) {
    const a = digits.slice(0, 4);
    const b = digits.slice(4, 7);
    const c = digits.slice(7, 11);
    return [a, b, c].filter(Boolean).join(" ");
  }
  const a = digits.slice(0, 3);
  const b = digits.slice(3, 6);
  const c = digits.slice(6, 10);
  return [a, b, c].filter(Boolean).join(" ");
}

/** Converts user input into the stored locked +63 string (or "" when cleared). */
export function toLockedPhValue(raw: string): string {
  const sub = extractPhSubscriber(raw);
  return sub ? `+63${sub}` : "";
}

/** True only for a complete, valid Philippine mobile number (+63 9XX XXX XXXX = 11-digit 09XX number). */
export function isValidPhMobile(raw: string): boolean {
  return /^9\d{9}$/.test(extractPhSubscriber(raw));
}
