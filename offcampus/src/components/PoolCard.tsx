import Link from "next/link";
import { formatDayLabel, formatTime } from "@/lib/time";
import { routeLabel } from "@/lib/trips";
import { approvedMembers, approvedTrips, ridersIn, shareFor, type PoolWithMembers } from "@/lib/pools";
import { seatsLeft } from "@/lib/vehicle";
import { formatRange } from "@/lib/cost";
import { Avatar } from "@/components/Avatar";
import { CreditCard } from "lucide-react";
import { Ico, CategoryIcon } from "@/components/icons";

type Props = {
  pool: PoolWithMembers;
  timeZone: string;
  campus: { lat: number; lng: number };
  showDay?: boolean;
  note?: string; // e.g. "Fits your trip"
  isMember?: boolean; // show "your share" instead of "if you join"
};

/** A pool (group ride) on the board or in suggestions. */
export function PoolCard({ pool, timeZone, campus, showDay = false, note, isMember = false }: Props) {
  const members = approvedMembers(pool);
  const trips = approvedTrips(pool);
  const { from, to } = routeLabel(pool.direction, pool.placeName);
  const seats = seatsLeft(trips, pool.carSize);
  // Members see today's split; visitors see the split if one more person joined.
  const share = isMember
    ? shareFor(trips, campus, pool.carSize).perPerson
    : shareFor([...trips, { ...trips[0], partySize: 1, costEstimateCents: null }], campus, pool.carSize).perPerson;

  return (
    <Link href={`/pools/${pool.id}`} className="card block border-brand-200 bg-brand-50/40 transition hover:border-brand-400">
      <div className="flex items-start justify-between gap-2">
        <p className="font-semibold">
          <CategoryIcon category={pool.hotspot?.category} className="mr-1" />{from} → {to}
        </p>
        <span className="shrink-0 rounded-full bg-brand-600 px-2 py-0.5 text-xs font-semibold text-white">
          {pool.status === "BOOKED" ? "Booked" : "Pool"}
        </span>
      </div>
      {/* One leave time for the whole pool (see autoPickupTime in lib/pickup.ts), shown big. */}
      <p className="mt-1 text-stone-700">
        <span className="text-xs font-semibold tracking-wide text-brand-700 uppercase">Leaves at </span>
        <span className="text-2xl font-bold text-stone-900">{formatTime(pool.pickupTime ?? pool.windowStart, timeZone)}</span>
        {showDay && <span className="text-sm"> · {formatDayLabel(pool.pickupTime ?? pool.windowStart, timeZone)}</span>}
      </p>
      <div className="mt-2 flex items-center gap-2">
        <div className="flex -space-x-2">
          {members.map((m) => (
            <Avatar key={m.id} src={m.user.image} name={m.user.firstName} size={28} ring />
          ))}
        </div>
        <p className="text-xs text-stone-600">
          {members.map((m) => m.user.firstName).join(", ")} · {ridersIn(trips)} riding · {seats} seat{seats === 1 ? "" : "s"} left
        </p>
      </div>
      <p className="mt-2 text-xs text-stone-600">
        ~{formatRange(share)} each{isMember ? "" : " if you join"}
        {pool.carSize === "XL" && <span className="ml-2 rounded-full bg-stone-800 px-2 py-0.5 text-sandstone-light">UberXL · 6 seats</span>}
        {pool.appSplitOnly && <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-800"><Ico as={CreditCard} className="mr-1" />Uber Split Fare only</span>}
        {pool.sameGenderOnly && <span className="ml-2 rounded-full bg-brand-50 px-2 py-0.5 text-brand-800">Same-gender</span>}
        {note && <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 font-medium text-emerald-800">{note}</span>}
      </p>
    </Link>
  );
}
