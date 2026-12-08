import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireProfile } from "@/lib/session";
import { formatDayLabel, formatTime, formatWindow } from "@/lib/time";
import { blockedUserIds, formatDollars, isLateNight, routeLabel } from "@/lib/trips";
import { CATEGORY_LABELS } from "@/lib/hotspots";
import { approvedMembers, approvedTrips, findPoolForTrip } from "@/lib/pools";
import { compatibleTrips, findMatchesForTrip, matchingTripLink, myOpenTrips } from "@/lib/match-queries";
import { formatRange } from "@/lib/cost";
import { shareFor } from "@/lib/pools";
import { PoolCard } from "@/components/PoolCard";
import { TripCard } from "@/components/TripCard";
import { JoinPanel } from "@/components/JoinPanel";
import { requestToJoin } from "@/app/pools/actions";
import { POOL_ERRORS } from "@/app/pools/errors";
import { cancelTrip } from "./actions";
import { blockUser } from "@/app/safety/actions";
import { rideAgainLabel, rideAgainStats } from "@/lib/rides";
import { cancelType, departureOf, reliabilityLabel } from "@/lib/reliability";

export default async function TripPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ posted?: string; left?: string; withdrawn?: string; error?: string }>;
}) {
  const user = await requireProfile();
  const { id } = await params;
  const { posted, left, withdrawn, error } = await searchParams;
  const campus = { lat: user.school.campusLat, lng: user.school.campusLng };
  const tz = user.school.timezone;

  const trip = await prisma.trip.findFirst({
    // schoolId keeps students from opening other schools' trips by guessing ids.
    where: { id, schoolId: user.schoolId },
    include: {
      user: { select: { id: true, firstName: true, image: true, classYear: true, bio: true, reliabilityScore: true } },
      hotspot: { select: { category: true, servedByShuttle: true, slug: true } },
      campusSpot: { select: { name: true } },
    },
  });
  if (!trip) notFound();

  const isMine = trip.userId === user.id;
  const rideAgain = rideAgainLabel((await rideAgainStats([trip.userId])).get(trip.userId));
  if (!isMine && (await blockedUserIds(user.id)).includes(trip.userId)) notFound();

  const { from, to } = routeLabel(trip.direction, trip.placeName);
  const icon = trip.hotspot ? CATEGORY_LABELS[trip.hotspot.category].icon : "📍";
  const isPast = trip.latestDeparture < new Date();
  const isActive = (trip.status === "OPEN" || trip.status === "POOLED") && !isPast;

  // Is this trip in a pool? (A "pool of one" just means someone asked to join.)
  const pool = await findPoolForTrip(trip.id);
  const poolHasOthers = pool ? approvedMembers(pool).length >= 2 : false;
  // The campus spot is private: only the owner and riders in the same pool see it.
  const canSeeSpot = isMine || Boolean(pool?.members.some((m) => m.userId === user.id && m.status === "APPROVED"));
  const campusSpot = trip.campusSpot ? trip.campusSpot.name + (trip.campusSpotNote ? ` (${trip.campusSpotNote})` : "") : trip.campusSpotNote;
  const pendingForMe = pool && isMine ? pool.members.filter((m) => m.status === "REQUESTED").length : 0;

  // Owner of an open trip: suggested matches + requests I've sent.
  const matches = isMine && trip.status === "OPEN" && !isPast ? await findMatchesForTrip(trip, user.id) : null;
  const myRequests = isMine
    ? await prisma.poolMember.findMany({
        where: { tripId: trip.id, userId: user.id, status: "REQUESTED" },
        include: { pool: { select: { id: true, placeName: true } } },
      })
    : [];

  // Someone else's trip that isn't in a full pool: can one of my trips join it?
  const joinTrips = pool ? approvedTrips(pool) : [trip];
  const myFitting = !isMine && isActive && !poolHasOthers ? compatibleTrips(await myOpenTrips(user.id), joinTrips) : [];

  return (
    <div className="space-y-4 pt-4">
      {error && <div className="rounded-2xl bg-red-50 p-3 text-sm text-red-700">{POOL_ERRORS[error] ?? "Something went wrong."}</div>}
      {left && (
        <div className={`rounded-2xl p-3 text-sm ${left === "late" ? "bg-amber-50 text-amber-900" : "bg-slate-100"}`}>
          You left the pool. Your trip is back on the ride board.
          {left === "late" && " Because it was less than 3 hours before the ride, it counted as a late cancel (−10 reliability)."}
        </div>
      )}
      {withdrawn && <div className="rounded-2xl bg-slate-100 p-3 text-sm">Request withdrawn.</div>}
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
        {trip.airportTerminal && (
          <Row label={trip.direction === "FROM_CAMPUS" ? "Drop-off" : "Arriving at"}>{trip.airportTerminal}</Row>
        )}
        {canSeeSpot && campusSpot && (
          <Row label={trip.direction === "FROM_CAMPUS" ? "Campus pickup" : "Campus drop-off"}>
            {campusSpot} <span className="text-xs text-slate-400">({isMine ? "only you and your pool" : "pool only"})</span>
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
          <p className="mt-1 text-xs text-slate-500">
            Reliability {trip.user.reliabilityScore}/100 · {reliabilityLabel(trip.user.reliabilityScore)}
          </p>
          {rideAgain && <p className="text-xs text-slate-500">{rideAgain}</p>}
        </div>
      </section>

      {/* ── Pool status ── */}
      {pool && poolHasOthers && (
        <Link href={`/pools/${pool.id}`} className="card block border-indigo-300 bg-indigo-50 text-sm">
          🚗 {isMine ? "Your trip is" : "This trip is"} part of a pool with {approvedMembers(pool).length} riders.{" "}
          <span className="font-semibold text-indigo-700">View pool →</span>
        </Link>
      )}
      {pendingForMe > 0 && (
        <Link href={`/pools/${pool!.id}`} className="card block border-amber-300 bg-amber-50 text-sm">
          🙋 {pendingForMe} student{pendingForMe === 1 ? " wants" : "s want"} to join your ride.{" "}
          <span className="font-semibold text-amber-800">Review →</span>
        </Link>
      )}
      {myRequests.map((r) => (
        <Link key={r.id} href={`/pools/${r.pool.id}`} className="card block text-sm">
          ⏳ Waiting for approval to join a pool to {r.pool.placeName}. <span className="text-indigo-600">View →</span>
        </Link>
      ))}

      {/* ── Owner: suggested matches ── */}
      {matches && (
        <section className="space-y-2">
          <h2 className="font-semibold">Suggested matches</h2>
          {matches.pools.length === 0 && matches.trips.length === 0 ? (
            <div className="card text-sm text-slate-600">
              No matches yet. We&apos;ll show students going the same way here as they post. Widening your time window helps.
            </div>
          ) : (
            <>
              {matches.pools.map(({ pool: p }) => (
                <PoolCard key={p.id} pool={p} timeZone={tz} campus={campus} note="Fits your trip" />
              ))}
              {matches.trips.map((m) => {
                const share = shareFor([trip, m.trip], campus).perPerson;
                return (
                  <div key={m.trip.id} className="space-y-2">
                    <TripCard trip={m.trip} timeZone={tz} isMine={false} note={`Overlap ${formatWindow(m.window.start, m.window.end, tz)}`} />
                    <form action={requestToJoin} className="flex items-center justify-between gap-2 px-1">
                      <input type="hidden" name="myTripId" value={trip.id} />
                      <input type="hidden" name="targetTripId" value={m.trip.id} />
                      <span className="text-xs text-slate-600">
                        ~{formatRange(share)} each together <span className="text-slate-400">(estimate)</span>
                      </span>
                      <button type="submit" className="btn-primary px-3 py-1.5 text-xs">Request to join</button>
                    </form>
                  </div>
                );
              })}
            </>
          )}
        </section>
      )}

      {/* ── Visitor: join this trip ── */}
      {!isMine && isActive && !poolHasOthers && (
        <JoinPanel
          groupTrips={joinTrips}
          myTrips={myFitting}
          target={{ targetTripId: trip.id }}
          postMatchingHref={matchingTripLink(
            { direction: trip.direction, earliest: trip.earliestDeparture, latest: trip.latestDeparture, hotspotSlug: trip.hotspot?.slug },
            tz,
          )}
          timeZone={tz}
          campus={campus}
        />
      )}

      {/* ── Visitor: report or block ── */}
      {!isMine && (
        <details className="card text-sm">
          <summary className="cursor-pointer text-slate-500">Report or block {trip.user.firstName}</summary>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Link href={`/report?user=${trip.userId}`} className="btn-secondary py-2">Report</Link>
            <form action={blockUser}>
              <input type="hidden" name="userId" value={trip.userId} />
              <button type="submit" className="btn-secondary w-full py-2 text-red-700">Block</button>
            </form>
          </div>
          <p className="hint mt-2">Blocking hides you from each other everywhere on OffCampus. They aren&apos;t told.</p>
        </details>
      )}

      {/* ── Owner: cancel ── */}
      {isMine && isActive && (
        <details className="card">
          <summary className="cursor-pointer text-sm font-semibold text-red-600">Cancel this trip</summary>
          <form action={cancelTrip} className="mt-3 space-y-2">
            <input type="hidden" name="tripId" value={trip.id} />
            <p className="text-sm text-slate-600">
              It will be removed from the ride board{poolHasOthers ? " and you'll leave your pool" : ""}. You can always post a new one.
              {poolHasOthers && pool && cancelType({ othersInPool: approvedMembers(pool).length - 1, departure: departureOf(pool) }) === "LATE_CANCEL" && (
                <strong className="mt-1 block text-red-700">It&apos;s less than 3 hours before the ride: this counts as a late cancel (−10 reliability).</strong>
              )}
            </p>
            <button type="submit" className="btn-secondary w-full border-red-300 text-red-700">Yes, cancel trip</button>
          </form>
        </details>
      )}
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
