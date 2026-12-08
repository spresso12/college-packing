import { Avatar } from "@/components/Avatar";
import Link from "next/link";
import { formatDayLabel, formatWindow } from "@/lib/time";
import { isLateNight, routeLabel, type TripWithPeople } from "@/lib/trips";
import { formatRange } from "@/lib/cost";
import { shareFor } from "@/lib/pools";
import { Car, CreditCard, Luggage, Moon } from "lucide-react";
import { Ico, CategoryIcon } from "@/components/icons";

type Props = {
  trip: TripWithPeople;
  timeZone: string;
  isMine: boolean;
  showDay?: boolean; // the board shows the day in a heading instead
  note?: string; // green badge, e.g. "Fits your trip"
  /** When given, shows "~$X each if you join" (the fare split with you). */
  campus?: { lat: number; lng: number };
};

/** One trip on the ride board or in "My trips". */
export function TripCard({ trip, timeZone, isMine, showDay = false, note, campus }: Props) {
  // Estimated fare for the car, split between their group and you (1 person).
  const share = campus && !isMine ? formatRange(shareFor([trip, { ...trip, partySize: 1 }], campus, trip.wantsXl ? "XL" : "STANDARD").perPerson) : null;
  const { from, to } = routeLabel(trip.direction, trip.placeName);
  const bags = [
    trip.largeBags > 0 && `${trip.largeBags} suitcase${trip.largeBags > 1 ? "s" : ""}`,
    trip.smallBags > 0 && `${trip.smallBags} backpack${trip.smallBags > 1 ? "s" : ""}`,
  ].filter(Boolean);

  return (
    <Link href={`/trips/${trip.id}`} className="card block transition hover:border-brand-300">
      <div className="flex items-start gap-3">
        <Avatar src={trip.user.image} name={trip.user.firstName} size={40} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">
            <CategoryIcon category={trip.hotspot?.category} className="mr-1" />{from} → {to}
          </p>
          <p className="text-sm text-stone-700">
            {showDay && `${formatDayLabel(trip.earliestDeparture, timeZone)} · `}
            {formatWindow(trip.earliestDeparture, trip.latestDeparture, timeZone)}
          </p>
          {share && <p className="text-sm font-medium text-emerald-800">~{share} each if you join</p>}
          <p className="mt-1 text-xs text-stone-500">
            {isMine ? "You" : trip.user.firstName}
            {trip.user.classYear && !isMine && ` · ${trip.user.classYear}`}
            {` · ${trip.partySize} ${trip.partySize === 1 ? "person" : "people"}`}
            {bags.length > 0 && ` · ${bags.join(", ")}`}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
            {note && <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-medium text-emerald-800">{note}</span>}
            {isMine && <span className="rounded-full bg-brand-100 px-2 py-0.5 font-medium text-brand-700">Your trip</span>}
            {trip.status !== "OPEN" && (
              <span className="rounded-full bg-stone-200 px-2 py-0.5 font-medium text-stone-700">{trip.status.toLowerCase()}</span>
            )}
            {trip.appSplitOnly ? (
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-800"><Ico as={CreditCard} className="mr-1" />Uber Split Fare riders only</span>
            ) : (
              trip.canUberSplit && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-800"><Ico as={CreditCard} className="mr-1" />Splits in Uber</span>
            )}
            {trip.wantsXl && (
              <span className="rounded-full bg-stone-800 px-2 py-0.5 text-sandstone-light"><Ico as={Car} className="mr-1" />Wants UberXL</span>
            )}
            {trip.sameGenderOnly && (
              <span className="rounded-full bg-brand-50 px-2 py-0.5 text-brand-800">Same-gender ride</span>
            )}
            {trip.airportTerminal && (
              <span className="rounded-full bg-sandstone-light px-2 py-0.5 text-stone-800"><Ico as={Luggage} className="mr-1" />{trip.airportTerminal}</span>
            )}
            {isLateNight(trip, timeZone) && (
              <span className="rounded-full bg-stone-800 px-2 py-0.5 text-sandstone-light"><Ico as={Moon} className="mr-1" />Late night</span>
            )}
            {trip.user.reliabilityScore < 80 && !isMine && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-800">Reliability {trip.user.reliabilityScore}</span>
            )}
          </div>
        </div>
      </div>
    </Link>
  );
}
