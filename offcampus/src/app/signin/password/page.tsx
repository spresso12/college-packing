import Link from "next/link";
import { PasswordForm } from "./PasswordForm";

// Only the owner's email (OWNER_EMAIL) is sent here, by requestSignInLink.
export default function PasswordPage() {
  return (
    <div className="space-y-5 pt-10 text-center">
      <div className="text-5xl">🔑</div>
      <h1 className="text-2xl font-bold">Enter your password</h1>
      <PasswordForm />
      <Link href="/signin" className="inline-block text-sm text-brand-600 underline">
        Use a different email
      </Link>
    </div>
  );
}
