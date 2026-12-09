import Link from "next/link";
import { requireProfile } from "@/lib/session";
import { CircleCheck } from "lucide-react";
import { HeroIcon } from "@/components/icons";

export default async function ReportThanksPage() {
  await requireProfile();
  return (
    <div className="card mt-6 space-y-3 py-8 text-center">
      <HeroIcon as={CircleCheck} />
      <h1 className="text-xl font-bold">Thanks for telling us</h1>
      <p className="text-sm text-stone-600">Their reliability score has been updated. Our team can see the report.</p>
      <Link href="/trips" className="btn-primary">Back to my trips</Link>
    </div>
  );
}
