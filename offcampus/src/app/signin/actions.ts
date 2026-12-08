"use server";
// Server actions run on the server when a form is submitted.

import { signIn } from "@/auth";
import { domainFromEmail } from "@/lib/email-domain";
import { findSchoolForEmail } from "@/lib/school";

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

  // Sends the email and redirects to /signin/check-email.
  // (signIn works by throwing a redirect, so don't wrap it in try/catch.)
  await signIn("resend", { email, redirectTo: "/board" });
}
