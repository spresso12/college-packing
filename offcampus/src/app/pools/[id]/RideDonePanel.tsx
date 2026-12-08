// After a finished ride. Nobody has to rate anyone: if everyone showed up and
// paid, there's nothing to do (everyone starts at 100/100). Only when something
// went wrong does a rider say what happened. They pick from a short list, never
// a number, and the app applies a fixed amount (see lib/reliability.ts):
//   Late ............... −20   (reportLate)
//   Didn't show up ..... −50   (reportNoShow)
//   Didn't pay ......... −100  (reportUnpaid: any rider, since riders pay each other)
//   Rude or unsafe ..... no change to the score; goes to moderators (/report)
import Link from "next/link";
import type { PoolWithMembers } from "@/lib/pools";
import { approvedMembers } from "@/lib/pools";
import { reportLate, reportNoShow, reportUnpaid } from "../ride-actions";
import { CircleCheck } from "lucide-react";
import { Ico } from "@/components/icons";

type Props = {
  pool: PoolWithMembers;
  meId: string;
  open: boolean; // false once the report window has passed
  lateReported: Set<string>; // userIds already reported late on this ride
  unpaidReported: Set<string>; // userIds already reported for not paying on this ride
};

// One small choice button. Every choice is its own tiny form.
function Choice({ action, poolId, memberId, children }: { action: (f: FormData) => Promise<void>; poolId: string; memberId: string; children: React.ReactNode }) {
  return (
    <form action={action}>
      <input type="hidden" name="poolId" value={poolId} />
      <input type="hidden" name="memberId" value={memberId} />
      <button type="submit" className="rounded-full border border-stone-300 bg-white px-3 py-1 hover:border-red-400">
        {children}
      </button>
    </form>
  );
}

export function RideDonePanel({ pool, meId, open, lateReported, unpaidReported }: Props) {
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
            {others.map((m) => {
              const checkedIn = Boolean(m.pickupConfirmedAt || m.atMeetingSpotAt);
              const late = lateReported.has(m.userId);
              return (
                <div key={m.id} className="space-y-1.5 rounded-xl bg-stone-50 p-2">
                  <p className="font-medium">What happened with {m.user.firstName}?</p>
                  <div className="flex flex-wrap gap-2">
                    {m.noShowAt ? (
                      <span className="text-stone-600">Reported: didn&apos;t show up</span>
                    ) : (
                      <>
                        {late ? (
                          <span className="text-stone-600">Reported: late</span>
                        ) : (
                          <Choice action={reportLate} poolId={pool.id} memberId={m.id}>Late</Choice>
                        )}
                        {/* Not offered once they checked in at the meeting spot: then they were there. */}
                        {!checkedIn && <Choice action={reportNoShow} poolId={pool.id} memberId={m.id}>Didn&apos;t show up</Choice>}
                      </>
                    )}
                    {!m.noShowAt &&
                      (unpaidReported.has(m.userId) ? (
                        <span className="text-stone-600">Reported: didn&apos;t pay</span>
                      ) : (
                        <Choice action={reportUnpaid} poolId={pool.id} memberId={m.id}>Didn&apos;t pay</Choice>
                      ))}
                    <Link
                      href={`/report?user=${m.userId}&pool=${pool.id}`}
                      className="rounded-full border border-stone-300 bg-white px-3 py-1 hover:border-red-400"
                    >
                      Rude or unsafe
                    </Link>
                  </div>
                </div>
              );
            })}
            <p className="hint">
              Late, didn&apos;t show up and didn&apos;t pay lower their reliability score. Rude or unsafe goes to
              our team instead, who can suspend the account.
            </p>
          </div>
        </details>
      )}
    </section>
  );
}
