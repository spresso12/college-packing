"use server";
// Server actions run on the server when a form is submitted.

import { signIn } from "@/auth";
import { domainFromEmail } from "@/lib/email-domain";
import { findSchoolForEmail } from "@/lib/school";
import { headers } from "next/headers";
import { HOUR, isRateLimited } from "@/lib/rate-limit";

export type SignInState = { error?: string } | undefined;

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

  // Anti-abuse: at most 5 sign-in emails per address and 20 per network per hour.
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if ((await isRateLimited(`signin-email:${email}`, 5, HOUR)) || (await isRateLimited(`signin-ip:${ip}`, 20, HOUR))) {
    return { error: "Too many sign-in emails. Wait an hour, or use the most recent link we sent you." };
  }

  // Sends the email and redirects to /signin/check-email.
  // (signIn works by throwing a redirect, so don't wrap it in try/catch.)
  await signIn("resend", { email, redirectTo: "/board" });
}
