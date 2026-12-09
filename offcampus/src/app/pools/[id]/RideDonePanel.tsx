// After a finished ride. Nobody has to rate anyone: if everyone showed up and
// paid, there's nothing to do (everyone starts at 100/100). Only when something
// went wrong does a rider report someone, on the /report page. They pick what
// happened and the app applies a fixed amount (see lib/reliability.ts):
//   Didn't show up ............ −50
//   Was late .................. −20
//   Didn't pay their share .... −100 (their score goes to 0)
import Link from "next/link";
import type { PoolWithMembers } from "@/lib/pools";
import { approvedMembers } from "@/lib/pools";
import { CircleCheck } from "lucide-react";
import { Ico } from "@/components/icons";

type Props = {
  pool: PoolWithMembers;
  meId: string;
  open: boolean; // false once the report window has passed
};

export function RideDonePanel({ pool, meId, open }: Props) {
  const others = approvedMembers(pool).filter((m) => m.userId !== meId);
  if (others.length === 0) return null;

  return (
    <section id="rate" className="card scroll-mt-20 space-y-2 text-sm">
      <p className="font-semibold text-stone-900">
        <Ico as={CircleCheck} className="mr-1 text-emerald-700" />
        Ride finished
      </p>
      <p className="text-stone-700">If it went well, you&apos;re all set. There&apos;s nothing to fill in.</p>

      {open && (
        <details>
          <summary className="cursor-pointer text-stone-600 underline">There was a problem</summary>
          <div className="mt-2 space-y-2">
            <div className="flex flex-wrap gap-2">
              {others.map((m) => (
                <Link
                  key={m.id}
                  href={`/report?user=${m.userId}&pool=${pool.id}`}
                  className="rounded-full border border-stone-300 bg-white px-3 py-1 hover:border-red-400"
                >
                  Report {m.user.firstName}
                </Link>
              ))}
            </div>
            <p className="hint">
              For someone who didn&apos;t show up, was late or didn&apos;t pay their share. It lowers their reliability
              score.
            </p>
          </div>
        </details>
      )}
    </section>
  );
}
