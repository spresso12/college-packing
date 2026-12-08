// Code sign-in for accounts without a real inbox: Apple's App Review team
// (Apple asks for a demo account) and your own test accounts.
//
// Turned on by two settings:
//   APP_REVIEW_EMAIL=appreview@stanford.edu,tester2@stanford.edu
//       one or more addresses at your school's domain, separated by commas
//   APP_REVIEW_CODE=<a long random code>   (at least 12 letters/numbers)
//       the same code works for every address in the list
// You type one of those emails, then the code on the "Check your email"
// page. No email is sent. Remove both settings to turn it off.
import { makeSignInToken } from "@/lib/password-login";

const MIN_CODE_LENGTH = 12;

function settings() {
  const emails = (process.env.APP_REVIEW_EMAIL ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  const code = process.env.APP_REVIEW_CODE?.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (emails.length === 0 || !code || code.length < MIN_CODE_LENGTH) return null;
  return { emails, code };
}

export function isReviewEmail(email: string): boolean {
  return settings()?.emails.includes(email) ?? false;
}

/**
 * If this is one of the code-sign-in accounts and the right code, makes a
 * one-time sign-in token (exactly like the one in a sign-in email) and returns it.
 */
export async function reviewSignInToken(email: string, typedCode: string): Promise<string | null> {
  const s = settings();
  if (!s || !s.emails.includes(email) || s.code !== typedCode) return null;
  return makeSignInToken(email);
}
