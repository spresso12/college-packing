import Link from "next/link";
import { formatDayLabel, formatTime } from "@/lib/time";
import { isLateNight, routeLabel } from "@/lib/trips";
import { approvedMembers, approvedTrips, type PoolWithMembers } from "@/lib/pools";
import { shownScore } from "@/lib/reliability";
import { seatsLeft } from "@/lib/vehicle";
import { Avatar } from "@/components/Avatar";
import { Car, CreditCard, Moon } from "lucide-react";
import { CategoryIcon } from "@/components/icons";
import { Chip, PeopleWithScores, StatusChip } from "@/components/RideBits";

type Props = {
  /** The school's short name, e.g. "Stanford" (shown instead of "Campus"). */
  home: string;
  pool: PoolWithMembers;
  timeZone: string;
  showDay?: boolean;
  note?: string; // e.g. "Fits your trip"
  isMember?: boolean; // you are in this ride (shows seats left)
  meId?: string; // shows me as "You" in the riders line
  requested?: boolean; // I asked to join and I'm waiting for an answer
};

/**
 * A pool (a group riding together), on the board, "My trips" and trip pages.
 * Layout (compact, since the board lists many): the leave time biggest, then
 * where it's going, then who's riding and the price. Same order as TripCard (see RideBits.tsx).
 */
export function PoolCard({ home, pool, timeZone, showDay = false, note, isMember = false, meId, requested = false }: Props) {
  const members = approvedMembers(pool);
  const trips = approvedTrips(pool);
  const { from, to } = routeLabel(pool.direction, pool.placeName, home);
  const seats = seatsLeft(trips, pool.carSize);
  const leaveAt = pool.pickupTime ?? pool.windowStart;
  const others = members.filter((m) => m.userId !== meId).map((m) => ({ name: m.user.firstName, score: shownScore(m.user) }));
  const lateNight = isLateNight({ earliestDeparture: pool.windowStart, latestDeparture: pool.windowEnd }, timeZone);

  // The status, in plain words, always with the seats left so nobody thinks a
  // ride is full when it isn't. (OffCampus doesn't book cars, so no "Booked".)
  const seatsText = seats > 0 ? `${seats} seat${seats === 1 ? "" : "s"} open` : "Full";
  // Past its leave time the group is on its way (it's marked finished a little later).
  const onTheWay = ["OPEN", "FULL", "BOOKED"].includes(pool.status) && (pool.pickupTime ?? pool.windowEnd) <= new Date();
  const status = isMember && onTheWay ? (
    <StatusChip tone="good">On the way</StatusChip>
  ) : isMember ? (
    <StatusChip tone="good">Matched · {seatsText}</StatusChip>
  ) : requested ? (
    <StatusChip tone="waiting">Request sent</StatusChip>
  ) : (
    <StatusChip tone="brand">Group · {seatsText}</StatusChip>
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
            {isMember && !onTheWay && seats > 0 && ` · ${seats} seat${seats === 1 ? "" : "s"} left`}
          </p>
        </div>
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
