import Link from "next/link";
import type { Trip } from "@prisma/client";
import { requestToJoin } from "@/app/pools/actions";
import { formatDayLabel, formatWindow } from "@/lib/time";
import { formatRange } from "@/lib/cost";
import { intersectWindows, windowOf } from "@/lib/matching";
import { shareFor } from "@/lib/pools";

type Props = {
  /** Trips already in the group (one trip, or a pool's approved trips). */
  groupTrips: Trip[];
  /** My open trips that fit this group. */
  myTrips: Trip[];
  target: { poolId: string } | { targetTripId: string };
  postMatchingHref: string;
  timeZone: string;
  campus: { lat: number; lng: number };
};

/** "Request to join" buttons, one per compatible trip of mine, or a link to post one. */
export function JoinPanel({ groupTrips, myTrips, target, postMatchingHref, timeZone, campus }: Props) {
  if (myTrips.length === 0) {
    return (
      <div className="card space-y-2 text-sm">
        <p className="font-semibold">Want to ride together?</p>
        <Link href={postMatchingHref} className="btn-primary w-full">Post a matching trip</Link>
      </div>
    );
  }

  return (
    <div className="card space-y-3">
      <p className="font-semibold">Ride together</p>
      {myTrips.map((mine) => {
        const shared = intersectWindows([...groupTrips, mine].map(windowOf));
        const { perPerson, fare } = shareFor([...groupTrips, mine], campus);
        return (
          <form key={mine.id} action={requestToJoin} className="space-y-2 rounded-xl bg-stone-50 p-3 text-sm">
            <input type="hidden" name="myTripId" value={mine.id} />
            {"poolId" in target ? (
              <input type="hidden" name="poolId" value={target.poolId} />
            ) : (
              <input type="hidden" name="targetTripId" value={target.targetTripId} />
            )}
            <p>
              With your trip on {formatDayLabel(mine.earliestDeparture, timeZone)} (
              {formatWindow(mine.earliestDeparture, mine.latestDeparture, timeZone)})
            </p>
            {shared && (
              <p className="text-stone-600">
                You&apos;d all leave between <strong>{formatWindow(shared.start, shared.end, timeZone)}</strong>
              </p>
            )}
            <p className="text-stone-600">
              About <strong>{formatRange(perPerson)} each</strong>{" "}
              <span className="text-xs text-stone-400">
                (est. {fare.source === "riders" ? "from riders' quotes" : "by distance"})
              </span>
            </p>
            <button type="submit" className="btn-primary w-full">Request to join</button>
          </form>
        );
      })}
    </div>
  );
}
