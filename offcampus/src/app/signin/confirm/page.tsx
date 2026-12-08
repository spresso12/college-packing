import Link from "next/link";
import { LogIn } from "lucide-react";
import { HeroIcon } from "@/components/icons";

// The sign-in email's button opens this page (see sendVerificationRequest in
// src/auth.ts). Opening it does nothing by itself, so an email scanner that
// "visits" the link can't use it up. Pressing the button signs you in.
export default async function ConfirmSignInPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; email?: string; callbackUrl?: string }>;
}) {
  const { token, email, callbackUrl } = await searchParams;
  if (!token || !email) {
    return (
      <div className="space-y-4 pt-10 text-center">
        <h1 className="text-2xl font-bold">That link is incomplete</h1>
        <Link href="/signin" className="btn-primary inline-block">Get a new link</Link>
      </div>
    );
  }
  // A normal form (GET) so the browser does a full page load and saves the sign-in cookie.
  return (
    <div className="space-y-5 pt-10 text-center">
      <HeroIcon as={LogIn} />
      <h1 className="text-2xl font-bold">Sign in to OffCampus</h1>
      <p className="text-stone-600">{email}</p>
      <form method="get" action="/api/auth/callback/resend">
        <input type="hidden" name="callbackUrl" value={callbackUrl || "/board"} />
        <input type="hidden" name="token" value={token} />
        <input type="hidden" name="email" value={email} />
        <button type="submit" className="btn-primary w-full">Sign in</button>
      </form>
    </div>
  );
}
