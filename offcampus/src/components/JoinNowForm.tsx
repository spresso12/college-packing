"use client";
// "Request to join" without posting a trip first. You only say how many
// people and suitcases you're bringing; the price per person updates live:
// the estimated fare for the car, split across everyone in the ride plus you.
import { useState } from "react";
import { requestToJoin } from "@/app/pools/actions";
import { formatRange, perPersonRange, type FareRange } from "@/lib/cost";

type Props = {
  target: { poolId: string } | { targetTripId: string };
  /** Estimated fare for the whole car. */
  fare: FareRange;
  /** People already riding (before you join). */
  ridersNow: number;
  /** How many more people fit (so we don't offer more). */
  seatsLeft: number;
};

export function JoinNowForm({ target, fare, ridersNow, seatsLeft }: Props) {
  const [people, setPeople] = useState(1);
  const total = ridersNow + people;
  const each = formatRange(perPersonRange(fare, total));
  const maxPeople = Math.max(1, Math.min(4, seatsLeft));

  return (
    <form action={requestToJoin} className="space-y-3 text-sm">
      {"poolId" in target ? (
        <input type="hidden" name="poolId" value={target.poolId} />
      ) : (
        <input type="hidden" name="targetTripId" value={target.targetTripId} />
      )}
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="label">People</span>
          <select name="partySize" className="input" value={people} onChange={(e) => setPeople(Number(e.target.value))}>
            {Array.from({ length: maxPeople }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>{n === 1 ? "Just me" : `${n} people`}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="label">Suitcases</span>
          <select name="largeBags" className="input" defaultValue={0}>
            {[0, 1, 2, 3, 4].map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </label>
      </div>
      <p className="rounded-xl bg-stone-50 p-3">
        About <strong className="text-base">{each} each</strong>
        <span className="block text-sm text-stone-600">
          Est. {formatRange({ low: fare.lowCents / 100, high: fare.highCents / 100 })} for the car, split {total} ways · check Uber/Lyft
        </span>
      </p>
      <button type="submit" className="btn-primary w-full">Request to join</button>
    </form>
  );
}
