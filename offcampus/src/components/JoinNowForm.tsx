"use client";
// "Request to join" without posting a trip first. You only say how many
// people and suitcases you're bringing. (No price estimate: the real fare is
// split once someone books.)
import { useState } from "react";
import { requestToJoin } from "@/app/pools/actions";
import { MAX_PARTY } from "@/lib/vehicle";
import { RequestNoteField } from "@/components/RequestNoteField";

type Props = {
  target: { poolId: string } | { targetTripId: string };
  /** How many more people fit (so we don't offer more). */
  seatsLeft: number;
};

export function JoinNowForm({ target, seatsLeft }: Props) {
  const [people, setPeople] = useState(1);
  const maxPeople = Math.max(1, Math.min(MAX_PARTY, seatsLeft));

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
      <RequestNoteField />
      <button type="submit" className="btn-primary w-full">Request to join</button>
    </form>
  );
}
