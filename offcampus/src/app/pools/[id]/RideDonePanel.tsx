// After a finished ride. Nobody has to review anyone: if everyone showed up and
// paid, there's nothing to do (everyone starts at 100/100). Only when something
// went wrong does a rider review someone, on the /report page. They pick one
// thing that happened and the app lowers the score by a fixed amount that
// nobody is shown (lib/report-rules.ts and lib/reliability.ts).
import Link from "next/link";
import type { PoolWithMembers } from "@/lib/pools";
import { approvedMembers } from "@/lib/pools";
import { CircleCheck } from "lucide-react";
import { Ico } from "@/components/icons";

type Props = {
  pool: PoolWithMembers;
  meId: string;
  open: boolean; // false once the report window has passed
  reviewed: string[]; // people I've already reviewed (one review each)
};

export function RideDonePanel({ pool, meId, open, reviewed }: Props) {
  const others = approvedMembers(pool).filter((m) => m.userId !== meId);
  if (others.length === 0) return null;
  // Who I can still review: not someone I've reviewed, or someone already marked as never showing up.
  const reviewable = others.filter((m) => !reviewed.includes(m.userId) && !m.noShowAt);

  return (
    <section id="rate" className="card scroll-mt-20 space-y-2 text-sm">
      <p className="font-semibold text-stone-900">
        <Ico as={CircleCheck} className="mr-1 text-emerald-700" />
        Ride finished
      </p>
      <p className="text-stone-700">If it went well, you&apos;re all set. There&apos;s nothing to fill in.</p>

      {open && reviewable.length > 0 && (
        <div className="space-y-2">
          <p className="text-stone-700">Did someone never show up, come late or not pay? Review them:</p>
          <div className="flex flex-wrap gap-2">
            {reviewable.map((m) => (
              <Link
                key={m.id}
                href={`/report?user=${m.userId}&pool=${pool.id}`}
                className="rounded-full border border-stone-300 bg-white px-3 py-1 font-medium text-stone-800 hover:border-brand-400"
              >
                Review {m.user.firstName}
              </Link>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
