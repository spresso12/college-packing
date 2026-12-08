import { Avatar } from "@/components/Avatar";
import { ReliabilityDot } from "@/components/ReliabilityDot";
import Link from "next/link";
import { formatDayLabel, formatWindow } from "@/lib/time";
import { isLateNight, routeLabel, type TripWithPeople } from "@/lib/trips";
import { formatRange } from "@/lib/cost";
import { shareFor } from "@/lib/pools";
import { Car, CreditCard, Moon } from "lucide-react";
import { CategoryIcon } from "@/components/icons";
import { Chip, StatusChip } from "@/components/RideBits";

type Props = {
  /** The school's short name, e.g. "Stanford" (shown instead of "Campus"). */
  home: string;
  trip: TripWithPeople;
  timeZone: string;
  isMine: boolean;
  showDay?: boolean; // the board shows the day in a heading instead
  note?: string; // green tag, e.g. "Fits your trip"
  /** When given, shows "~$X each if you join" (the fare split with you). */
  campus?: { lat: number; lng: number };
};

/** My own trip's status, in plain words. */
function myStatus(trip: TripWithPeople) {
  if (trip.status === "CANCELLED") return <StatusChip tone="quiet">Cancelled</StatusChip>;
  if (trip.status === "COMPLETED") return <StatusChip tone="quiet">Done</StatusChip>;
  if (trip.status === "EXPIRED" || trip.latestDeparture < new Date()) return <StatusChip tone="quiet">Ended</StatusChip>;
  if (trip.status === "POOLED") return <StatusChip tone="good">Matched</StatusChip>;
  return <StatusChip tone="waiting">Looking for riders</StatusChip>;
}

/**
 * One trip (a student looking for others to ride with), on the ride board and
 * in "My trips". Same top-to-bottom order as PoolCard (see RideBits.tsx).
 */
export function TripCard({ home, trip, timeZone, isMine, showDay = false, note, campus }: Props) {
  // Estimated fare for the car, split between their group and you (1 person).
  const share = campus && !isMine ? formatRange(shareFor([trip, { ...trip, partySize: 1 }], campus, trip.wantsXl ? "XL" : "STANDARD").perPerson) : null;
  const { from, to } = routeLabel(trip.direction, trip.placeName, home);
  const bags = [
    trip.largeBags > 0 && `${trip.largeBags} suitcase${trip.largeBags > 1 ? "s" : ""}`,
    trip.smallBags > 0 && `${trip.smallBags} backpack${trip.smallBags > 1 ? "s" : ""}`,
  ].filter(Boolean);
  const who = [
    isMine ? "You" : trip.user.firstName,
    !isMine && trip.user.classYear,
    `${trip.partySize} ${trip.partySize === 1 ? "person" : "people"}`,
    ...bags,
  ].filter(Boolean);
  const lateNight = isLateNight(trip, timeZone);
  const lowReliability = trip.user.reliabilityScore < 80 && !isMine;

  return (
    <Link href={`/trips/${trip.id}`} className="card block py-3 transition hover:border-brand-300">
      <div className="flex items-start justify-between gap-3">
        {/* The window they can leave in. */}
        <p className="text-xl font-bold leading-tight tabular-nums text-stone-900">
          {showDay && <span className="font-semibold text-stone-600">{formatDayLabel(trip.earliestDeparture, timeZone)} · </span>}
          {formatWindow(trip.earliestDeparture, trip.latestDeparture, timeZone)}
        </p>
        {isMine && myStatus(trip)}
      </div>

      <p className="mt-0.5 font-semibold leading-snug text-stone-800">
        <CategoryIcon category={trip.hotspot?.category} className="mr-1.5 text-stone-600" />
        {from} → {to}
        {trip.airportTerminal && <span className="font-normal text-stone-600"> · {trip.airportTerminal}</span>}
      </p>

      <div className="mt-2 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <Avatar src={trip.user.image} name={trip.user.firstName} size={22} />
          <p className="truncate text-stone-600">{who.join(" · ")}</p>
        </div>
        {share && (
          <p className="shrink-0 text-right text-stone-900">
            {/* One line: what you'd pay if you join. */}
            <span className="font-semibold">~{share}</span> <span className="text-stone-600">if you join</span>
          </p>
        )}
      </div>

      {(note || lowReliability || trip.sameGenderOnly || trip.wantsXl || trip.appSplitOnly || lateNight) && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {note && <StatusChip tone="good">{note}</StatusChip>}
          {lowReliability && (
            <Chip>
              <ReliabilityDot score={trip.user.reliabilityScore} />Reliability {trip.user.reliabilityScore}
            </Chip>
          )}
          {trip.sameGenderOnly && <Chip>Women only</Chip>}
          {trip.wantsXl && <Chip icon={Car}>Wants UberXL</Chip>}
          {trip.appSplitOnly && <Chip icon={CreditCard}>Uber Split Fare only</Chip>}
          {lateNight && <Chip icon={Moon}>Late night</Chip>}
        </div>
      )}
    </Link>
  );
}
