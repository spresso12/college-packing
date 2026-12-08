// A sign-in for Apple's App Review team. Reviewers don't have a school email
// inbox, so Apple asks for a demo account they can sign in with.
//
// Turned on by two settings (only while your app is in review):
//   APP_REVIEW_EMAIL=appreview@stanford.edu   (an address at your school's domain)
//   APP_REVIEW_CODE=<a long random code>      (at least 12 letters/numbers)
// The reviewer types that email, then that code on the "Check your email"
// page. No email is sent. Remove both settings once the app is approved.
import { makeSignInToken } from "@/lib/password-login";

const MIN_CODE_LENGTH = 12;

function settings() {
  const email = process.env.APP_REVIEW_EMAIL?.trim().toLowerCase();
  const code = process.env.APP_REVIEW_CODE?.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!email || !code || code.length < MIN_CODE_LENGTH) return null;
  return { email, code };
}

export function isReviewEmail(email: string): boolean {
  return settings()?.email === email;
}

/**
 * If this is the review account and the right code, makes a one-time sign-in
 * token (exactly like the one in a sign-in email) and returns it.
 */
export async function reviewSignInToken(email: string, typedCode: string): Promise<string | null> {
  const s = settings();
  if (!s || s.email !== email || s.code !== typedCode) return null;
  return makeSignInToken(email);
}
