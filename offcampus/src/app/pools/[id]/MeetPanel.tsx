// "Meet up" on the pool page (members only).
//
// OffCampus riders meet in person at the meeting spot FIRST, and only then
// does the booker call the Uber/Lyft. Before the car is called there's no
// license plate to look for, so this panel helps riders find each other:
// big photos, a "how to find me" note, and who's already there.
import type { PoolWithMembers } from "@/lib/pools";
import { approvedMembers } from "@/lib/pools";
import { formatTime } from "@/lib/time";
import { FIND_ME_MAX, meetCode, meetOpensAt, meetProgress } from "@/lib/meetup";
import { Avatar } from "@/components/Avatar";
import { ReliabilityScore } from "@/components/ReliabilityScore";
import { shownScore } from "@/lib/reliability";
import { arriveAtSpot, setFindMeNote } from "../ride-actions";
import { MeetCode } from "./MeetCode";
import { MapPin } from "lucide-react";
import { Ico } from "@/components/icons";
import { SaveButton } from "@/components/SaveButton";

type Props = { pool: PoolWithMembers; meId: string; timeZone: string; now?: Date };

export function MeetPanel({ pool, meId, timeZone, now = new Date() }: Props) {
  const members = approvedMembers(pool);
  const me = members.find((m) => m.userId === meId)!;
  const opensAt = meetOpensAt(pool);
  const open = now >= opensAt;
  const { here, total, everyoneHere } = meetProgress(members);
  const booked = pool.status === "BOOKED";
  const code = meetCode(pool.id);
  const names = members.map((m) => m.user.firstName).join(" · ");

  return (
    <section id="meet" className="card scroll-mt-20 space-y-3 text-sm">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Find each other</h2>
        {/* Only once check-in is open: before that, nobody could have checked in. */}
        {open && (
          <span className={`text-sm font-semibold ${everyoneHere ? "text-emerald-800" : "text-stone-600"}`}>
            {here} of {total} here
          </span>
        )}
      </div>

      {/* A shared color + word, so riders can recognize each other at a busy spot */}
      <MeetCode label={code.label} hex={code.hex} names={names} />

      {/* Everyone, with big photos so you can spot them */}
      <ul className="space-y-2">
        {members.map((m) => (
          <li key={m.id} className="flex items-center gap-3">
            <Avatar src={m.user.image} name={m.user.firstName} size={44} />
            <div className="min-w-0 flex-1">
              <p className="font-medium">
                {m.userId === meId ? "You" : m.user.firstName}
                <ReliabilityScore score={shownScore(m.user)} />
              </p>
              {m.findMeNote && <p className="truncate text-stone-600">&ldquo;{m.findMeNote}&rdquo;</p>}
            </div>
            {/* Only what we know: they tapped "I'm here", or they haven't yet.
                (We never guess "on the way".) */}
            {(open || m.atMeetingSpotAt) && (
              <span className={`shrink-0 text-sm ${m.atMeetingSpotAt ? "font-semibold text-emerald-800" : "text-stone-600"}`}>
                {m.atMeetingSpotAt ? "Here" : "Not here yet"}
              </span>
            )}
          </li>
        ))}
      </ul>

      {everyoneHere && (
        <p className="rounded-xl bg-emerald-50 p-2 text-sm font-semibold text-emerald-900">
          {booked ? "Everyone's here. Pay before you get in." : "Everyone's here. Time to book."}
        </p>
      )}

      {/* (The "Your car" box was removed: riders see the car in the chat or Uber app.) */}
      {/* My own check-in */}
      {!open ? (
        <p className="text-sm text-stone-600">
          Check-in opens at {formatTime(opensAt, timeZone)}.
        </p>
      ) : me.atMeetingSpotAt ? (
        <form action={arriveAtSpot}>
          <input type="hidden" name="poolId" value={pool.id} />
          <input type="hidden" name="step" value="undo" />
          <button type="submit" className="text-sm text-stone-600 underline">I stepped away</button>
        </form>
      ) : (
        <form action={arriveAtSpot}>
          <input type="hidden" name="poolId" value={pool.id} />
          <button type="submit" className="btn-primary w-full py-3"><Ico as={MapPin} className="mr-1" />I&apos;m here</button>
        </form>
      )}

      {/* How to find me */}
      <form action={setFindMeNote} className="space-y-1">
        <input type="hidden" name="poolId" value={pool.id} />
        <label htmlFor="findMe" className="text-sm font-medium text-stone-600">How to find me</label>
        <div className="flex gap-2">
          <input
            id="findMe"
            name="findMe"
            maxLength={FIND_ME_MAX}
            defaultValue={me.findMeNote ?? ""}
            placeholder="e.g. red jacket, big blue suitcase"
            className="input flex-1"
          />
          <SaveButton />
        </div>
      </form>
    </section>
  );
}
