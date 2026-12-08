import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireProfile } from "@/lib/session";
import { formatDayLabel, formatTime, formatWindow } from "@/lib/time";
import { blockedUserIds, formatDollars, isLateNight, routeLabel } from "@/lib/trips";
import { CATEGORY_LABELS } from "@/lib/hotspots";
import { cancelTrip } from "./actions";

export default async function TripPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ posted?: string }>;
}) {
  const user = await requireProfile();
  const { id } = await params;
  const { posted } = await searchParams;
  const tz = user.school.timezone;

  const trip = await prisma.trip.findFirst({
    // schoolId keeps students from opening other schools' trips by guessing ids.
    where: { id, schoolId: user.schoolId },
    include: {
      user: { select: { id: true, firstName: true, image: true, classYear: true, bio: true, reliabilityScore: true } },
      hotspot: { select: { category: true, servedByShuttle: true } },
    },
  });
  if (!trip) notFound();

  const isMine = trip.userId === user.id;
  if (!isMine && (await blockedUserIds(user.id)).includes(trip.userId)) notFound();

  const { from, to } = routeLabel(trip.direction, trip.placeName);
  const icon = trip.hotspot ? CATEGORY_LABELS[trip.hotspot.category].icon : "📍";
  const isPast = trip.latestDeparture < new Date();

  return (
    <div className="space-y-4 pt-4">
      {posted && (
        <div className="rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-800">
          ✅ <strong>Trip posted!</strong> Students at your school can see it on the ride board.
        </div>
      )}

      <div>
        <Link href="/board" className="text-sm text-indigo-600">← Ride board</Link>
        <h1 className="mt-1 text-2xl font-bold">
          {icon} {from} → {to}
        </h1>
        <p className="text-slate-700">
          {formatDayLabel(trip.earliestDeparture, tz)} · leaving {formatWindow(trip.earliestDeparture, trip.latestDeparture, tz)}
        </p>
        {trip.status !== "OPEN" && (
          <p className="mt-1 inline-block rounded-full bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-700">
            {trip.status.toLowerCase()}
          </p>
        )}
      </div>

      <section className="card space-y-2 text-sm">
        <Row label="People">{trip.partySize}</Row>
        <Row label="Luggage">
          {trip.largeBags} suitcase{trip.largeBags === 1 ? "" : "s"}, {trip.smallBags} backpack{trip.smallBags === 1 ? "" : "s"}
        </Row>
        {trip.flightTime && (
          <Row label="Flight">
            {/* The flight number is only shown to the owner. */}
            {isMine && trip.flightNumber ? `${trip.flightNumber} · ` : ""}
            {trip.direction === "FROM_CAMPUS" ? "departs" : "lands"} {formatDayLabel(trip.flightTime, tz)} {formatTime(trip.flightTime, tz)}
          </Row>
        )}
        {isMine && trip.placeAddress && <Row label="Exact address">{trip.placeAddress} <span className="text-xs text-slate-400">(only you)</span></Row>}
        {trip.costEstimateCents != null && <Row label="Fare estimate">{formatDollars(trip.costEstimateCents)} for the car</Row>}
        {trip.notes && <Row label="Notes">{trip.notes}</Row>}
        {isLateNight(trip, tz) && <p className="text-violet-800">🌙 Late-night trip: safe-ride check-ins will apply.</p>}
        {trip.hotspot?.servedByShuttle && (
          <p className="text-emerald-800">💡 A free campus shuttle also goes here.</p>
        )}
      </section>

      {/* Who posted it */}
      <section className="card flex gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={trip.user.image ?? ""} alt="" className="h-14 w-14 shrink-0 rounded-full bg-slate-200 object-cover" />
        <div className="text-sm">
          <p className="font-semibold">
            {isMine ? "You" : trip.user.firstName}
            {trip.user.classYear && <span className="font-normal text-slate-500"> · {trip.user.classYear}</span>}
          </p>
          {trip.user.bio && <p className="text-slate-600">{trip.user.bio}</p>}
          <p className="mt-1 text-xs text-slate-500">Reliability {trip.user.reliabilityScore}/100</p>
        </div>
      </section>

      {isMine && trip.status === "OPEN" && !isPast ? (
        <details className="card">
          <summary className="cursor-pointer text-sm font-semibold text-red-600">Cancel this trip</summary>
          <form action={cancelTrip} className="mt-3 space-y-2">
            <input type="hidden" name="tripId" value={trip.id} />
            <p className="text-sm text-slate-600">It will be removed from the ride board. You can always post a new one.</p>
            <button type="submit" className="btn-secondary w-full border-red-300 text-red-700">Yes, cancel trip</button>
          </form>
        </details>
      ) : !isMine ? (
        <button type="button" disabled className="btn-primary w-full">Request to join (coming in Milestone 3)</button>
      ) : null}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className="w-28 shrink-0 text-slate-500">{label}</span>
      <span className="text-slate-900">{children}</span>
    </div>
  );
}
