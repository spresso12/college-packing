import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { SignInForm } from "./SignInForm";

// Messages for the ?error=... values Auth.js (or our own code) can send here.
const ERROR_MESSAGES: Record<string, string> = {
  school: "That email domain isn't supported yet. Use your school email.",
  suspended: "This account can't sign in right now. Contact support if you think this is a mistake.",
  Verification: "That sign-in link expired or was already used. Request a new one below.",
  AccessDenied: "Sign-in was blocked. Use your school email address.",
  Configuration: "Sign-in is misconfigured on the server. Check AUTH_SECRET and the database settings.",
};

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  if (await getCurrentUser()) redirect("/board");

  const { error } = await searchParams;
  const message = error ? (ERROR_MESSAGES[error] ?? "Something went wrong. Please try again.") : null;

  return (
    <div className="space-y-6 pt-6">
      <div>
        <h1 className="text-2xl font-bold">Sign in</h1>
        <p className="mt-1 text-slate-600">
          OffCampus is only for verified students. We&apos;ll email a link to your school address. No password
          needed.
        </p>
      </div>

      {message && <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{message}</div>}

      <div className="card">
        <SignInForm />
      </div>

      <p className="text-xs text-slate-500">
        By continuing you agree to the <Link href="/terms" className="underline">Terms</Link>,{" "}
        <Link href="/privacy" className="underline">Privacy Policy</Link> and{" "}
        <Link href="/guidelines" className="underline">Community Guidelines</Link>. You must be 18 or older.
      </p>
    </div>
  );
}
