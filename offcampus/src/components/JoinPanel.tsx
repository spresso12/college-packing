import type { Trip } from "@prisma/client";
import { requestToJoin } from "@/app/pools/actions";
import { formatDayLabel, formatWindow } from "@/lib/time";
import { formatRange } from "@/lib/cost";
import { intersectWindows, windowOf } from "@/lib/matching";
import { ridersIn, shareFor } from "@/lib/pools";
import { seatsLeft, type CarSize } from "@/lib/vehicle";
import { JoinNowForm } from "@/components/JoinNowForm";

type Props = {
  /** Trips already in the group (one trip, or a pool's approved trips). */
  groupTrips: Trip[];
  /** The pool's car (a single posted trip rides in a regular car). */
  carSize?: CarSize;
  /** My open trips that fit this group. */
  myTrips: Trip[];
  target: { poolId: string } | { targetTripId: string };
  /** Not used any more (you can join without posting); kept so callers still compile. */
  postMatchingHref?: string;
  timeZone: string;
  campus: { lat: number; lng: number };
};

/**
 * "Request to join": straight away (no trip needed), or with one of my posted
 * trips that fits this ride.
 */
export function JoinPanel({ groupTrips, carSize = "STANDARD", myTrips, target, timeZone, campus }: Props) {
  const { fare } = shareFor(groupTrips, campus, carSize);
  const ridersNow = ridersIn(groupTrips);
  const seats = seatsLeft(groupTrips, carSize);

  return (
    <div className="card space-y-3">
      <p className="font-semibold">Ride together</p>
      <JoinNowForm target={target} fare={fare} ridersNow={ridersNow} seatsLeft={seats} />
      {myTrips.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-stone-500">Or join with a trip you posted</summary>
          <div className="mt-2 space-y-2">
            {myTrips.map((mine) => {
              const shared = intersectWindows([...groupTrips, mine].map(windowOf));
              const { perPerson } = shareFor([...groupTrips, mine], campus, carSize);
              return (
                <form key={mine.id} action={requestToJoin} className="space-y-2 rounded-xl bg-stone-50 p-3">
                  <input type="hidden" name="myTripId" value={mine.id} />
                  {"poolId" in target ? (
                    <input type="hidden" name="poolId" value={target.poolId} />
                  ) : (
                    <input type="hidden" name="targetTripId" value={target.targetTripId} />
                  )}
                  <p>
                    Your trip on {formatDayLabel(mine.earliestDeparture, timeZone)} (
                    {formatWindow(mine.earliestDeparture, mine.latestDeparture, timeZone)})
                  </p>
                  {shared && (
                    <p className="text-stone-600">
                      You&apos;d all leave between <strong>{formatWindow(shared.start, shared.end, timeZone)}</strong>
                    </p>
                  )}
                  <p className="text-stone-600">About <strong>{formatRange(perPerson)} each</strong></p>
                  <button type="submit" className="btn-secondary w-full py-2">Request with this trip</button>
                </form>
              );
            })}
          </div>
        </details>
      )}
    </div>
  );
}
