import Link from "next/link";
import { PasswordForm } from "./PasswordForm";
import { KeyRound } from "lucide-react";
import { HeroIcon } from "@/components/icons";

// Only the owner's email (OWNER_EMAIL) is sent here, by requestSignInLink.
export default function PasswordPage() {
  return (
    <div className="space-y-5 pt-10 text-center">
      <HeroIcon as={KeyRound} />
      <h1 className="text-2xl font-bold">Enter your password</h1>
      <PasswordForm />
      <Link href="/signin" className="inline-block text-sm text-brand-600 underline">
        Use a different email
      </Link>
    </div>
  );
}
