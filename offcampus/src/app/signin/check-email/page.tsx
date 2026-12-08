import Link from "next/link";

export default function CheckEmailPage() {
  const isDev = process.env.NODE_ENV !== "production" && !process.env.AUTH_RESEND_KEY;

  return (
    <div className="space-y-4 pt-10 text-center">
      <div className="text-5xl">📬</div>
      <h1 className="text-2xl font-bold">Check your email</h1>
      <p className="text-slate-600">
        We sent you a sign-in link. It expires in 15 minutes. Check your spam folder if you don&apos;t see it.
      </p>
      {isDev && (
        <p className="rounded-xl bg-amber-50 p-3 text-left text-sm text-amber-800">
          <strong>Dev mode:</strong> no email was sent. Copy the link from the terminal running{" "}
          <code>npm run dev</code>.
        </p>
      )}
      <Link href="/signin" className="inline-block text-sm text-indigo-600 underline">
        Use a different email
      </Link>
    </div>
  );
}
