import Link from "next/link";
import { formatDayLabel, formatTime } from "@/lib/time";
import { isLateNight, routeLabel } from "@/lib/trips";
import { approvedMembers, approvedTrips, shareFor, type PoolWithMembers } from "@/lib/pools";
import { seatsLeft } from "@/lib/vehicle";
import { formatRange } from "@/lib/cost";
import { Avatar } from "@/components/Avatar";
import { Car, CreditCard, Moon } from "lucide-react";
import { CategoryIcon } from "@/components/icons";
import { Chip, PeopleWithScores, StatusChip } from "@/components/RideBits";

type Props = {
  /** The school's short name, e.g. "Stanford" (shown instead of "Campus"). */
  home: string;
  pool: PoolWithMembers;
  timeZone: string;
  campus: { lat: number; lng: number };
  showDay?: boolean;
  note?: string; // e.g. "Fits your trip"
  isMember?: boolean; // show "your share" instead of "if you join"
  meId?: string; // shows me as "You" in the riders line
};

/**
 * A pool (a group riding together), on the board, "My trips" and trip pages.
 * Layout (compact, since the board lists many): the leave time biggest, then
 * where it's going, then who's riding and the price. Same order as TripCard (see RideBits.tsx).
 */
export function PoolCard({ home, pool, timeZone, campus, showDay = false, note, isMember = false, meId }: Props) {
  const members = approvedMembers(pool);
  const trips = approvedTrips(pool);
  const { from, to } = routeLabel(pool.direction, pool.placeName, home);
  const seats = seatsLeft(trips, pool.carSize);
  const leaveAt = pool.pickupTime ?? pool.windowStart;
  // Members see today's split; visitors see the split if one more person joined.
  const share = isMember
    ? shareFor(trips, campus, pool.carSize).perPerson
    : shareFor([...trips, { ...trips[0], partySize: 1, costEstimateCents: null }], campus, pool.carSize).perPerson;
  const others = members.filter((m) => m.userId !== meId).map((m) => ({ name: m.user.firstName, score: m.user.reliabilityScore }));
  const lateNight = isLateNight({ earliestDeparture: pool.windowStart, latestDeparture: pool.windowEnd }, timeZone);

  // The status, in plain words.
  const status =
    pool.status === "BOOKED" ? (
      <StatusChip tone="good">Booked</StatusChip>
    ) : isMember ? (
      <StatusChip tone="good">Matched</StatusChip>
    ) : (
      <StatusChip tone="brand">Group · {seats} seat{seats === 1 ? "" : "s"} open</StatusChip>
    );

  return (
    <Link href={`/pools/${pool.id}`} className="card block py-3 transition hover:border-brand-300">
      <div className="flex items-start justify-between gap-3">
        {/* One leave time for the whole pool (see autoPickupTime in lib/pickup.ts). */}
        <p className="text-xl font-bold leading-tight tabular-nums text-stone-900">
          {showDay && <span className="font-semibold text-stone-600">{formatDayLabel(leaveAt, timeZone)} · </span>}
          {formatTime(leaveAt, timeZone)}
        </p>
        {status}
      </div>

      <p className="mt-0.5 font-semibold leading-snug text-stone-800">
        <CategoryIcon category={pool.hotspot?.category} className="mr-1.5 text-stone-600" />
        {from} → {to}
      </p>

      <div className="mt-2 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex shrink-0 -space-x-2">
            {members.slice(0, 4).map((m) => (
              <Avatar key={m.id} src={m.user.image} name={m.user.firstName} size={22} ring />
            ))}
          </div>
          <p className="truncate text-stone-600">
            <PeopleWithScores people={others} includesMe={Boolean(meId && isMember)} />
            {isMember && seats > 0 && ` · ${seats} seat${seats === 1 ? "" : "s"} left`}
          </p>
        </div>
        <p className="shrink-0 text-right text-stone-900">
          {/* One line: "~$15–23 each" (yours) or "~$15–23 if you join" (your cost). */}
          <span className="font-semibold">~{formatRange(share)}</span>{" "}
          {isMember ? "each" : <span className="text-stone-600">if you join</span>}
        </p>
      </div>

      {(note || pool.carSize === "XL" || pool.appSplitOnly || pool.sameGenderOnly || lateNight) && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {note && <StatusChip tone="good">{note}</StatusChip>}
          {pool.sameGenderOnly && <Chip>Women only</Chip>}
          {pool.carSize === "XL" && <Chip icon={Car}>UberXL</Chip>}
          {pool.appSplitOnly && <Chip icon={CreditCard}>Uber Split Fare only</Chip>}
          {lateNight && <Chip icon={Moon}>Late night</Chip>}
        </div>
      )}
    </Link>
  );
}
