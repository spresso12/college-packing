import Link from "next/link";
import { requireProfile } from "@/lib/session";

export default async function ReportThanksPage() {
  await requireProfile();
  return (
    <div className="card mt-6 space-y-3 py-8 text-center">
      <p className="text-3xl">🛡️</p>
      <h1 className="text-xl font-bold">Thanks for telling us</h1>
      <p className="text-sm text-slate-600">A moderator will review your report. If you&apos;re ever in danger, call 911 first.</p>
      <Link href="/trips" className="btn-primary">Back to my trips</Link>
    </div>
  );
}
