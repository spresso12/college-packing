// After a finished ride. Nobody has to rate anyone: if everyone showed up and
// paid, there's nothing to do. Only when something went wrong can a rider
// report it, which is the only way a reliability score goes down (everyone
// starts at 100/100). The reports are the same ones as on the riders list:
// "Didn't show up" (−20), and "Report" for anything else.
import Link from "next/link";
import type { PoolWithMembers } from "@/lib/pools";
import { approvedMembers } from "@/lib/pools";
import { reportNoShow } from "../ride-actions";
import { CircleCheck } from "lucide-react";
import { Ico } from "@/components/icons";

type Props = {
  pool: PoolWithMembers;
  meId: string;
  open: boolean; // false once the report window has passed
  isBooker: boolean; // the booker marks unpaid shares in "Booking & paying"
};

export function RideDonePanel({ pool, meId, open, isBooker }: Props) {
  const others = approvedMembers(pool).filter((m) => m.userId !== meId);
  if (others.length === 0) return null;

  return (
    <section id="rate" className="card scroll-mt-20 space-y-2 text-sm">
      <p className="font-semibold text-stone-900">
        <Ico as={CircleCheck} className="mr-1 text-emerald-700" />
        Ride finished
      </p>
      <p className="text-stone-700">If everyone showed up and paid, you&apos;re all set. There&apos;s nothing to rate.</p>

      {open && (
        <details>
          <summary className="cursor-pointer text-stone-600 underline">Someone didn&apos;t show up or didn&apos;t pay?</summary>
          <div className="mt-2 space-y-2">
            {others.map((m) => (
              <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-stone-50 p-2">
                <span className="font-medium">{m.user.firstName}</span>
                <div className="flex flex-wrap items-center gap-3">
                  {m.noShowAt ? (
                    <span className="text-stone-600">Reported as a no-show</span>
                  ) : (
                    // Not offered if they checked in at the meeting spot: then they were there.
                    !m.pickupConfirmedAt &&
                    !m.atMeetingSpotAt && (
                      <form action={reportNoShow}>
                        <input type="hidden" name="poolId" value={pool.id} />
                        <input type="hidden" name="memberId" value={m.id} />
                        <button type="submit" className="text-red-700 underline">Didn&apos;t show up</button>
                      </form>
                    )
                  )}
                  <Link href={`/report?user=${m.userId}&pool=${pool.id}`} className="text-stone-600 underline">
                    Something else
                  </Link>
                </div>
              </div>
            ))}
            <p className="hint">
              {isBooker
                ? "Someone didn't pay you? Mark it in Booking & paying above."
                : "Only reports like these lower someone's reliability score."}
            </p>
          </div>
        </details>
      )}
    </section>
  );
}
