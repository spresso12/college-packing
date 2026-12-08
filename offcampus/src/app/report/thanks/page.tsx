import Link from "next/link";
import { requireProfile } from "@/lib/session";
import { ShieldCheck } from "lucide-react";
import { HeroIcon } from "@/components/icons";

export default async function ReportThanksPage() {
  await requireProfile();
  return (
    <div className="card mt-6 space-y-3 py-8 text-center">
      <HeroIcon as={ShieldCheck} />
      <h1 className="text-xl font-bold">Thanks for telling us</h1>
      <p className="text-sm text-stone-600">A moderator will review it. In danger? Call 911.</p>
      <Link href="/trips" className="btn-primary">Back to my trips</Link>
    </div>
  );
}
