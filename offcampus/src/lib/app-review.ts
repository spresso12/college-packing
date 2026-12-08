// A sign-in for Apple's App Review team. Reviewers don't have a school email
// inbox, so Apple asks for a demo account they can sign in with.
//
// Turned on by two settings (only while your app is in review):
//   APP_REVIEW_EMAIL=appreview@stanford.edu   (an address at your school's domain)
//   APP_REVIEW_CODE=<a long random code>      (at least 12 letters/numbers)
// The reviewer types that email, then that code on the "Check your email"
// page. No email is sent. Remove both settings once the app is approved.
import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/db";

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
  const token = randomBytes(16).toString("hex").toUpperCase();
  // Auth.js stores sha256(token + AUTH_SECRET), never the token itself.
  const hashed = createHash("sha256").update(`${token}${process.env.AUTH_SECRET ?? ""}`).digest("hex");
  await prisma.verificationToken.create({ data: { identifier: email, token: hashed, expires: new Date(Date.now() + 5 * 60_000) } });
  return token;
}
