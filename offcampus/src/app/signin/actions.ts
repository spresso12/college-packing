"use server";
// Server actions run on the server when a form is submitted.

import { signIn } from "@/auth";
import { domainFromEmail } from "@/lib/email-domain";
import { findSchoolForEmail } from "@/lib/school";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { INVITE_COOKIE, isInviteCode } from "@/lib/invites";
import { HOUR, isRateLimited } from "@/lib/rate-limit";
import { isReviewEmail, reviewSignInToken } from "@/lib/app-review";
import { isPasswordEmail, passwordSignInToken } from "@/lib/password-login";

export type SignInState = { error?: string; go?: string } | undefined;

const SIGNIN_EMAIL_COOKIE = "oc_signin_email";

/**
 * The code from the sign-in email, typed in by hand. Returns the same
 * address the email's link points to, so Auth.js signs them in.
 */
export async function enterSignInCode(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const email = (await cookies()).get(SIGNIN_EMAIL_COOKIE)?.value;
  if (!email) return { error: "That took too long. Ask for a new code." };
  const code = String(formData.get("code") ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (await isRateLimited(`signin-code:${email}`, 10, 15 * 60_000)) {
    return { error: "Too many tries. Ask for a new code." };
  }
  // Apple's App Review account (see src/lib/app-review.ts).
  if (isReviewEmail(email)) {
    const token = await reviewSignInToken(email, code);
    if (!token) return { error: "That code isn't right." };
    return { go: `/api/auth/callback/resend?${new URLSearchParams({ callbackUrl: "/board", token, email })}` };
  }
  if (!isInviteCode(code)) return { error: "The code has 8 letters and numbers." };
  // The page does a full load of this address (see CodeForm), so the
  // sign-in cookie Auth.js sets there is saved properly.
  return { go: `/api/auth/callback/resend?${new URLSearchParams({ callbackUrl: "/board", token: code, email })}` };
}

/** The owner's password (only for OWNER_EMAIL, see src/lib/password-login.ts). */
export async function enterPassword(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const email = (await cookies()).get(SIGNIN_EMAIL_COOKIE)?.value;
  if (!email || !isPasswordEmail(email)) return { error: "That took too long. Start again." };
  // 10 tries per 15 minutes stops anyone guessing.
  if (await isRateLimited(`signin-password:${email}`, 10, 15 * 60_000)) {
    return { error: "Too many tries. Wait 15 minutes." };
  }
  const token = await passwordSignInToken(email, String(formData.get("password") ?? ""));
  if (!token) return { error: "That password isn't right." };
  return { go: `/api/auth/callback/resend?${new URLSearchParams({ callbackUrl: "/board", token, email })}` };
}

export async function requestSignInLink(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();

  const domain = domainFromEmail(email);
  if (!domain) return { error: "Please enter a valid email address." };

  // Friendly check before handing off to Auth.js (which checks again in auth.ts).
  const school = await findSchoolForEmail(email);
  if (!school) {
    return {
      error: `OffCampus isn't available for @${domain} yet. Sign up with your school email, like you@stanford.edu.`,
    };
  }

  // The owner's account signs in with a password instead (see src/lib/password-login.ts).
  // Checked before the email limits below, since no email is sent.
  if (isPasswordEmail(email)) {
    (await cookies()).set(SIGNIN_EMAIL_COOKIE, email, { httpOnly: true, sameSite: "lax", maxAge: 15 * 60, path: "/" });
    redirect("/signin/password");
  }

  // Anti-abuse: at most 5 sign-in emails per address and 20 per network per hour.
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if ((await isRateLimited(`signin-email:${email}`, 5, HOUR)) || (await isRateLimited(`signin-ip:${ip}`, 20, HOUR))) {
    return { error: "Too many sign-in emails. Wait an hour, or use the most recent link we sent you." };
  }

  // Came from an invite link? Remember the code until their account is created
  // (see createUser in src/auth.ts). Only the code is stored, nothing personal.
  const invite = String(formData.get("invite") ?? "");
  if (isInviteCode(invite)) {
    (await cookies()).set(INVITE_COOKIE, invite, { httpOnly: true, sameSite: "lax", maxAge: 7 * 86_400, path: "/" });
  }

  // Remembered for 15 minutes so /signin/check-email can take the typed code.
  (await cookies()).set(SIGNIN_EMAIL_COOKIE, email, { httpOnly: true, sameSite: "lax", maxAge: 15 * 60, path: "/" });
  // The App Review account gets no email: the reviewer types the code Apple was given.
  if (isReviewEmail(email)) redirect("/signin/check-email");

  // Sends the email. `redirect: false` so we go to our own page next: the
  // code form there must post to /signin/check-email, not an Auth.js address.
  const next = String(await signIn("resend", { email, redirectTo: "/board", redirect: false }));
  // A blocked sign-in comes back as an error address like /signin?error=school.
  if (next.includes("error=")) {
    const at = next.indexOf("/signin?");
    redirect(at >= 0 ? next.slice(at) : "/signin?error=AccessDenied");
  }
  redirect("/signin/check-email");
}
