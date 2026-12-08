import Link from "next/link";
import { CodeForm } from "./CodeForm";
import { Mail } from "lucide-react";
import { HeroIcon } from "@/components/icons";
import { testInboxOn } from "@/lib/test-inbox";

export default function CheckEmailPage() {
  const testInbox = testInboxOn();
  const isDev = !testInbox && process.env.NODE_ENV !== "production" && !process.env.AUTH_RESEND_KEY;

  return (
    <div className="space-y-5 pt-10 text-center">
      <HeroIcon as={Mail} />
      <h1 className="text-2xl font-bold">Check your email</h1>
      <p className="text-stone-600">Tap the link we sent, or type its code here. Not there? Check spam.</p>
      {isDev && (
        <p className="rounded-xl bg-amber-50 p-3 text-left text-sm text-amber-800">
          <strong>Dev mode:</strong> no email was sent. The link and code are in the terminal running{" "}
          <code>npm run dev</code>.
        </p>
      )}
      {testInbox && (
        <p className="rounded-xl bg-amber-50 p-3 text-left text-sm text-amber-800">
          <strong>Test inbox is on:</strong> no email was sent.{" "}
          <a href="/test-inbox" target="_blank" className="font-semibold underline">
            Open the test inbox
          </a>{" "}
          to see the code.
        </p>
      )}
      <CodeForm />
      <Link href="/signin" className="inline-block text-sm text-brand-600 underline">
        Use a different email
      </Link>
    </div>
  );
}
