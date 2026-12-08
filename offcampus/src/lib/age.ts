// Age check for the 18+ rule. We only use the birth date to run this check;
// it is never saved to the database.

/**
 * Parses "YYYY-MM-DD" (what <input type="date"> sends) into numbers.
 * We avoid `new Date("YYYY-MM-DD")` because it treats the date as UTC midnight,
 * which can shift the day depending on your timezone.
 */
export function parseIsoDate(value: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];

  // Reject impossible dates like 2005-02-31.
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    return null;
  }
  return { year, month, day };
}

/** Full years between a birth date and `today`. */
export function ageOn(birth: { year: number; month: number; day: number }, today: Date): number {
  let age = today.getFullYear() - birth.year;
  const birthdayNotYetThisYear =
    today.getMonth() + 1 < birth.month ||
    (today.getMonth() + 1 === birth.month && today.getDate() < birth.day);
  if (birthdayNotYetThisYear) age -= 1;
  return age;
}

export type AgeCheck = { ok: true } | { ok: false; reason: "invalid" | "under18" };

/** Checks a "YYYY-MM-DD" birth date. */
export function checkAdult(birthDate: string, today: Date = new Date()): AgeCheck {
  const birth = parseIsoDate(birthDate);
  if (!birth) return { ok: false, reason: "invalid" };

  const age = ageOn(birth, today);
  // Over 120 or in the future = typo.
  if (age < 0 || age > 120) return { ok: false, reason: "invalid" };
  if (age < 18) return { ok: false, reason: "under18" };
  return { ok: true };
}
