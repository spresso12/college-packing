// After a completed ride: "Would you ride with them again?"
import type { PoolWithMembers } from "@/lib/pools";
import { approvedMembers } from "@/lib/pools";
import { rateRider } from "../ride-actions";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import { Ico } from "@/components/icons";

type Props = {
  pool: PoolWithMembers;
  meId: string;
  myRatings: Map<string, boolean>; // rateeId -> wouldRideAgain
  open: boolean; // false once the rating window has passed
};

export function RatePanel({ pool, meId, myRatings, open }: Props) {
  const others = approvedMembers(pool).filter((m) => m.userId !== meId);
  if (others.length === 0) return null;

  return (
    <section id="rate" className="card scroll-mt-20 space-y-3 text-sm">
      <div>
        <h2 className="font-semibold">How was the ride?</h2>
        <p className="text-stone-600">
          Would you ride with them again? Others only see totals, never who said what.
        </p>
      </div>
      {others.map((m) => {
        const current = myRatings.get(m.userId);
        return (
          <div key={m.id} className="flex items-center justify-between gap-2">
            <span className="font-medium">{m.user.firstName}</span>
            {open ? (
              <form action={rateRider} className="flex gap-2">
                <input type="hidden" name="poolId" value={pool.id} />
                <input type="hidden" name="rateeId" value={m.userId} />
                <button
                  name="value"
                  value="yes"
                  aria-pressed={current === true}
                  className={`rounded-full border px-3 py-1 ${current === true ? "border-emerald-600 bg-emerald-50 text-emerald-800" : "border-stone-300"}`}
                >
                  <Ico as={ThumbsUp} className="mr-1" />Yes
                </button>
                <button
                  name="value"
                  value="no"
                  aria-pressed={current === false}
                  className={`rounded-full border px-3 py-1 ${current === false ? "border-red-500 bg-red-50 text-red-700" : "border-stone-300"}`}
                >
                  <Ico as={ThumbsDown} className="mr-1" />No
                </button>
              </form>
            ) : (
              <span className="text-xs text-stone-500">{current === undefined ? "Not rated" : <Ico as={current ? ThumbsUp : ThumbsDown} />}</span>
            )}
          </div>
        );
      })}
      <p className="hint">Something serious happened? Use &ldquo;Report&rdquo; next to their name instead.</p>
    </section>
  );
}
