// Sign in with a password instead of an emailed code, for ONE account: the
// site owner's. Everyone else still signs in with their school email.
//
// Turned on by two settings (in Vercel → Settings → Environment Variables):
//   OWNER_EMAIL=you@stanford.edu
//   OWNER_PASSWORD=<a password of at least 12 characters>
// Leave either one out and password sign-in is off.
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/db";

const MIN_PASSWORD_LENGTH = 12;

function ownerSettings() {
  const email = process.env.OWNER_EMAIL?.trim().toLowerCase();
  const password = process.env.OWNER_PASSWORD;
  if (!email || !password || password.length < MIN_PASSWORD_LENGTH) return null;
  return { email, password };
}

/** Does this email sign in with a password? */
export function isPasswordEmail(email: string): boolean {
  return ownerSettings()?.email === email;
}

/** Compares two strings without leaking, through timing, how much of them matched. */
function sameSecret(a: string, b: string): boolean {
  const hash = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(hash(a), hash(b));
}

/**
 * Makes a one-time sign-in token, exactly like the one in a sign-in email,
 * valid for 5 minutes. Auth.js turns it into a normal signed-in session.
 */
export async function makeSignInToken(email: string): Promise<string> {
  const token = randomBytes(16).toString("hex").toUpperCase();
  // Auth.js stores sha256(token + AUTH_SECRET), never the token itself.
  const hashed = createHash("sha256").update(`${token}${process.env.AUTH_SECRET ?? ""}`).digest("hex");
  await prisma.verificationToken.create({ data: { identifier: email, token: hashed, expires: new Date(Date.now() + 5 * 60_000) } });
  return token;
}

/** Right email and password? Returns a sign-in token, otherwise null. */
export async function passwordSignInToken(email: string, password: string): Promise<string | null> {
  const s = ownerSettings();
  if (!s || s.email !== email || !sameSecret(password, s.password)) return null;
  return makeSignInToken(email);
}
