// "Meet up" on the pool page (members only).
//
// OffCampus riders meet in person at the meeting spot FIRST, and only then
// does the booker call the Uber/Lyft. Before the car is called there's no
// license plate to look for, so this panel helps riders find each other:
// big photos, a "how to find me" note, and who's already there.
import type { PoolWithMembers } from "@/lib/pools";
import { approvedMembers } from "@/lib/pools";
import { formatTime } from "@/lib/time";
import { CAR_DESCRIPTION_MAX, FIND_ME_MAX, meetCode, meetOpensAt, meetProgress } from "@/lib/meetup";
import { Avatar } from "@/components/Avatar";
import { arriveAtSpot, setCarDescription, setFindMeNote } from "../ride-actions";
import { MeetCode } from "./MeetCode";
import { Car, Lock, MapPin } from "lucide-react";
import { Ico } from "@/components/icons";

type Props = { pool: PoolWithMembers; meId: string; timeZone: string; now?: Date };

export function MeetPanel({ pool, meId, timeZone, now = new Date() }: Props) {
  const members = approvedMembers(pool);
  const me = members.find((m) => m.userId === meId)!;
  const opensAt = meetOpensAt(pool);
  const open = now >= opensAt;
  const { here, total, everyoneHere } = meetProgress(members);
  const booked = pool.status === "BOOKED";
  const isBooker = pool.bookerId === meId;
  const code = meetCode(pool.id);
  const names = members.map((m) => m.user.firstName).join(" · ");

  return (
    <section id="meet" className="card scroll-mt-20 space-y-3 text-sm">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Find each other</h2>
        <span className="text-xs text-stone-400"><Ico as={Lock} className="mr-1" />Pool only</span>
      </div>

      <p className="text-stone-600">
        Meet at <strong>{pool.pickupSpot ?? "the meeting spot"}</strong> first. Nobody books the car until everyone is
        there.
      </p>

      {/* A shared color + word, so riders can recognize each other at a busy spot */}
      <MeetCode label={code.label} hex={code.hex} names={names} />
      <p className="hint">
        Not sure it&apos;s them? Ask &ldquo;{code.label}?&rdquo;. Only your pool knows the code.
      </p>

      {/* Everyone, with big photos so you can spot them */}
      <ul className="grid grid-cols-2 gap-3">
        {members.map((m) => (
          <li key={m.id} className={`rounded-xl p-3 text-center ${m.atMeetingSpotAt ? "bg-emerald-50" : "bg-stone-50"}`}>
            <div className="flex justify-center">
              <Avatar src={m.user.image} name={m.user.firstName} size={72} />
            </div>
            <p className="mt-1 font-medium">{m.userId === meId ? "You" : m.user.firstName}</p>
            <p className={`text-xs ${m.atMeetingSpotAt ? "font-medium text-emerald-800" : "text-stone-500"}`}>
              {m.atMeetingSpotAt ? `Here since ${formatTime(m.atMeetingSpotAt, timeZone)}` : "On the way"}
            </p>
            {m.findMeNote && <p className="mt-1 text-xs text-stone-700">&ldquo;{m.findMeNote}&rdquo;</p>}
          </li>
        ))}
      </ul>

      <p className={`rounded-xl p-2 text-xs ${everyoneHere ? "bg-emerald-50 text-emerald-900" : "bg-stone-50 text-stone-700"}`}>
        {everyoneHere
          ? booked
            ? "Everyone's here and the car is booked. Pay or accept Split Fare before you get in."
            : "Everyone's here. Time to book."
          : `${here} of ${total} at the meeting spot.`}
      </p>

      {/* Which car: the booker copies it from the Uber/Lyft app */}
      {booked && pool.carDescription && (
        <p className="rounded-xl bg-brand-50 p-3 text-brand-900">
          <Ico as={Car} className="mr-1" />Look for: <strong>{pool.carDescription}</strong>
          <span className="block text-xs">Check the plate before you get in.</span>
        </p>
      )}
      {booked && isBooker && (
        <form action={setCarDescription} className="space-y-1">
          <input type="hidden" name="poolId" value={pool.id} />
          <label htmlFor="car" className="text-xs font-medium text-stone-600">Your car (from the app)</label>
          <div className="flex gap-2">
            <input
              id="car"
              name="car"
              maxLength={CAR_DESCRIPTION_MAX}
              defaultValue={pool.carDescription ?? ""}
              placeholder="e.g. White Toyota Camry · 8ABC123"
              className="input flex-1"
            />
            <button type="submit" className="btn-secondary px-3 py-2">Share</button>
          </div>
        </form>
      )}

      {/* My own check-in */}
      {!open ? (
        <p className="text-xs text-stone-500">
          &ldquo;I&apos;m here&rdquo; opens at {formatTime(opensAt, timeZone)}.
        </p>
      ) : me.atMeetingSpotAt ? (
        <form action={arriveAtSpot}>
          <input type="hidden" name="poolId" value={pool.id} />
          <input type="hidden" name="step" value="undo" />
          <button type="submit" className="text-xs text-stone-500 underline">I stepped away</button>
        </form>
      ) : (
        <form action={arriveAtSpot}>
          <input type="hidden" name="poolId" value={pool.id} />
          <button type="submit" className="btn-primary w-full py-3"><Ico as={MapPin} className="mr-1" />I&apos;m at the meeting spot</button>
        </form>
      )}

      {/* How to find me */}
      <form action={setFindMeNote} className="space-y-1">
        <input type="hidden" name="poolId" value={pool.id} />
        <label htmlFor="findMe" className="text-xs font-medium text-stone-600">How to find me</label>
        <div className="flex gap-2">
          <input
            id="findMe"
            name="findMe"
            maxLength={FIND_ME_MAX}
            defaultValue={me.findMeNote ?? ""}
            placeholder="e.g. red jacket, big blue suitcase"
            className="input flex-1"
          />
          <button type="submit" className="btn-secondary px-3 py-2">Save</button>
        </div>
      </form>
    </section>
  );
}
