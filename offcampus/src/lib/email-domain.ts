// Pure helpers for email addresses (no database), so they're easy to test.

/**
 * Returns the lowercase domain of an email ("Ann@Stanford.edu" -> "stanford.edu"),
 * or null if it doesn't look like a valid email address.
 */
export function domainFromEmail(email: string): string | null {
  const trimmed = email.trim().toLowerCase();
  const at = trimmed.lastIndexOf("@");

  // Need something before the @ and something after it.
  if (at < 1 || at === trimmed.length - 1) return null;
  // Only one @ allowed.
  if (trimmed.indexOf("@") !== at) return null;

  const domain = trimmed.slice(at + 1);
  // Letters, digits, dots and dashes, ending in a real-looking TLD (.edu, .com…).
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(domain)) return null;

  return domain;
}

/**
 * True if the email belongs exactly to the school's domain.
 * We match exactly (not subdomains), so "x@alumni.stanford.edu" does NOT count
 * as "stanford.edu". Add a separate school row if you want to allow a subdomain.
 */
export function emailMatchesSchoolDomain(email: string, schoolDomain: string): boolean {
  return domainFromEmail(email) === schoolDomain.trim().toLowerCase();
}
