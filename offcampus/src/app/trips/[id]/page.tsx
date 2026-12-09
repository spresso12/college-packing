import { Avatar } from "@/components/Avatar";
import { ReliabilityScore } from "@/components/ReliabilityScore";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { reportWindowOpen } from "@/lib/rides";
import { requireProfile } from "@/lib/session";
import { formatDayLabel, formatTime, formatWindow } from "@/lib/time";
import { blockedUserIds, isLateNight, routeLabel } from "@/lib/trips";
import { approvedMembers, approvedTrips, findPoolForTrip, hasLeft, poolInclude } from "@/lib/pools";
import { compatibleTrips, findMatchesForTrip, matchingTripLink, myOpenTrips } from "@/lib/match-queries";
import { PoolCard } from "@/components/PoolCard";
import { TripCard } from "@/components/TripCard";
import { JoinPanel } from "@/components/JoinPanel";
import { RequestNoteField } from "@/components/RequestNoteField";
import { requestToJoin } from "@/app/pools/actions";
import { POOL_ERRORS } from "@/app/pools/errors";
import { cancelTrip } from "./actions";
import { shownScore } from "@/lib/reliability";
import { CircleCheck, Info, Moon, Pencil, UserPlus } from "lucide-react";
import { Ico, CategoryIcon } from "@/components/icons";

export default async function TripPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ posted?: string; left?: string; withdrawn?: string; error?: string; edited?: string; ask?: string }>;
}) {
  const user = await requireProfile();
  const { id } = await params;
  const { posted, left, withdrawn, error, edited, ask } = await searchParams;
  const tz = user.school.timezone;

  const trip = await prisma.trip.findFirst({
    // schoolId keeps students from opening other schools' trips by guessing ids.
    where: { id, schoolId: user.schoolId },
    include: {
      user: { select: { id: true, firstName: true, image: true, reliabilityScore: true, completedRides: true } },
      hotspot: { select: { category: true, servedByShuttle: true, slug: true, address: true } },
      campusSpot: { select: { name: true } },
    },
  });
  if (!trip) notFound();

  const isMine = trip.userId === user.id;
  if (!isMine && (await blockedUserIds(user.id)).includes(trip.userId)) notFound();

  const { from, to } = routeLabel(trip.direction, trip.placeName, user.school.shortName);
  const isPast = trip.latestDeparture < new Date();
  const isActive = (trip.status === "OPEN" || trip.status === "POOLED") && !isPast;

  // Is this trip in a pool? (A "pool of one" just means someone asked to join.)
  const pool = await findPoolForTrip(trip.id);
  const poolHasOthers = pool ? approvedMembers(pool).length >= 2 : false;
  // Riding with others and the ride has left: no editing or cancelling any more.
  const rideLeft = Boolean(pool && poolHasOthers && hasLeft(pool));
  // The campus spot is private: only the owner and riders in the same pool see it.
  const canSeeSpot = isMine || Boolean(pool?.members.some((m) => m.userId === user.id && m.status === "APPROVED"));
  const campusSpot = trip.campusSpot ? trip.campusSpot.name + (trip.campusSpotNote ? ` (${trip.campusSpotNote})` : "") : trip.campusSpotNote;
  const pendingForMe = pool && isMine ? pool.members.filter((m) => m.status === "REQUESTED").length : 0;
  // A finished trip: a way back to its ride, to review someone while reviews are open.
  const finishedRide =
    isMine && trip.status === "COMPLETED"
      ? await prisma.poolMember.findFirst({
          where: { tripId: trip.id, status: "APPROVED", pool: { status: "COMPLETED" } },
          select: { pool: { select: { id: true, completedAt: true } } },
        })
      : null;

  // Owner of an open trip: suggested matches + requests I've sent.
  const matches = isMine && trip.status === "OPEN" && !isPast ? await findMatchesForTrip(trip, user.id) : null;
  const myRequests = isMine
    ? await prisma.poolMember.findMany({
        where: { tripId: trip.id, userId: user.id, status: "REQUESTED" },
        include: { pool: { include: poolInclude } }, // shown as a ride card, like the matches
      })
    : [];

  // Just posted and someone is already going the same way at the same time?
  // Ask straight away if they want to ride together (a group first, since it
  // already has people; otherwise the best-fitting single trip).
  // "Join this ride" on the form (?ask=pool:<id> or trip:<id>) picks which one.
  const [askKind, askId] = (ask ?? "").split(":");
  const askedPool = askKind === "pool" ? matches?.pools.find((m) => m.pool.id === askId)?.pool : undefined;
  const askedTrip = askKind === "trip" ? matches?.trips.find((m) => m.trip.id === askId) : undefined;
  const offerPool = posted && matches ? (askedTrip ? undefined : askedPool ?? matches.pools[0]?.pool) : undefined;
  const offerTrip = posted && matches && !offerPool ? askedTrip ?? matches.trips[0] : undefined;
  const asking = Boolean(askedPool || askedTrip); // they already chose to join this one
  const otherMatches = matches ? matches.pools.length + matches.trips.length - (offerPool || offerTrip ? 1 : 0) : 0;

  // Someone else's trip that isn't in a full pool: can one of my trips join it?
  const joinTrips = pool ? approvedTrips(pool) : [trip];
  const myFitting = !isMine && isActive && !poolHasOthers ? compatibleTrips(await myOpenTrips(user.id), joinTrips) : [];

  return (
    <div className="space-y-4 pt-4">
      {error && <div className="rounded-2xl bg-red-50 p-3 text-sm text-red-700">{POOL_ERRORS[error] ?? "Something went wrong."}</div>}
      {/* Right after leaving a ride: say clearly that it worked. */}
      {left && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900" role="status">
          <p className="font-semibold"><Ico as={CircleCheck} className="mr-1" />You&apos;ve left the pool</p>
          <p className="mt-1">
            You&apos;re no longer in that group, and they&apos;ve been told why. We also emailed you a confirmation. Your trip
            is still posted: if your time changed,{" "}
            <Link href={`/trips/${trip.id}/edit`} className="font-semibold underline">change it</Link> and we&apos;ll look
            for a new match.
          </p>
        </div>
      )}
      {finishedRide && reportWindowOpen(finishedRide.pool.completedAt) && (
        <Link href={`/pools/${finishedRide.pool.id}#rate`} className="card block text-sm font-semibold text-brand-700">
          This ride is finished. Open your ride →
        </Link>
      )}
      {withdrawn && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900" role="status">
          <p className="font-semibold"><Ico as={CircleCheck} className="mr-1" />Request withdrawn</p>
          <p className="mt-1">You&apos;re no longer asking to join that ride. Your trip is still posted.</p>
        </div>
      )}
      {edited && (
        <div className="rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-800">
          <Ico as={CircleCheck} className="mr-1" /><strong>Changes saved.</strong>{poolHasOthers ? " Your pool has been told." : ""}
        </div>
      )}
      {posted && !offerPool && !offerTrip && (
        <div className="rounded-2xl bg-emerald-50 p-3 text-emerald-800">
          <Ico as={CircleCheck} className="mr-1" /><strong>Trip posted!</strong>{" "}
          {matches && matches.nearMisses.length > 0 ? (
            <>
              Someone is going at the same time, but can&apos;t take you yet.{" "}
              <a href="#near-misses" className="font-semibold underline">See why</a>
            </>
          ) : (
            "We'll tell you when someone matches."
          )}
        </div>
      )}
      {(offerPool || offerTrip) && (
        <section id="ride-together" className="card scroll-mt-20 space-y-3 border-brand-300 bg-brand-50/60">
          {!asking && (
            <p className="text-emerald-800">
              <Ico as={CircleCheck} className="mr-1" /><strong>Trip posted!</strong>
            </p>
          )}
          <div>
            <h2 className="text-xl font-bold text-stone-900">Want to ride together?</h2>
            <p className="text-stone-700">
              {offerPool
                ? `${namesOf(approvedMembers(offerPool).map((m) => m.user.firstName))} ${approvedMembers(offerPool).length === 1 ? "is" : "are"} already going the same way at the same time. You could meet up, ride together and split the fare.`
                : `${offerTrip!.trip.user.firstName ?? "Another student"} is already going the same way at the same time. You could share one car and split the fare.`}
            </p>
          </div>
          {offerPool ? (
            <PoolCard home={user.school.shortName} pool={offerPool} timeZone={tz} showDay />
          ) : (
            <TripCard home={user.school.shortName} trip={offerTrip!.trip} timeZone={tz} isMine={false} showDay />
          )}
          <form action={requestToJoin} className="grid grid-cols-2 gap-2">
            <input type="hidden" name="myTripId" value={trip.id} />
            {offerPool ? (
              <input type="hidden" name="poolId" value={offerPool.id} />
            ) : (
              <input type="hidden" name="targetTripId" value={offerTrip!.trip.id} />
            )}
            <div className="col-span-2"><RequestNoteField /></div>
            <button type="submit" className="btn-primary">Yes, ask to join</button>
            <Link href={`/trips/${trip.id}`} scroll={false} className="btn-secondary">No thanks</Link>
          </form>
          <p className="text-sm text-stone-600">
            {offerPool ? "They" : offerTrip!.trip.user.firstName ?? "They"} will see your request and can say yes. If you say no thanks, your trip stays posted and others can still find you.
            {otherMatches > 0 && ` ${otherMatches} more ride${otherMatches === 1 ? "" : "s"} that fit${otherMatches === 1 ? "s is" : " are"} below.`}
          </p>
        </section>
      )}

      <div>
        <Link href="/board" className="text-sm text-brand-600">← Rides</Link>
        <h1 className="mt-1 text-2xl font-bold">
          <CategoryIcon category={trip.hotspot?.category} className="mr-1" />{from} → {to}
        </h1>
        {trip.hotspot?.address && <p className="text-sm text-stone-600">{trip.hotspot.address}</p>}
        <p className="text-stone-700">
          {formatDayLabel(trip.earliestDeparture, tz)} · leaving {formatWindow(trip.earliestDeparture, trip.latestDeparture, tz)}
        </p>
        {trip.status !== "OPEN" && (
          <p className="mt-1 inline-block rounded-full bg-stone-200 px-2 py-0.5 text-sm font-semibold text-stone-700">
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
          <Row label={trip.direction === "FROM_CAMPUS" ? "Meeting spot" : "Campus drop-off"}>
            {campusSpot} <span className="text-sm text-stone-600">({isMine ? "only you and your pool" : "pool only"})</span>
          </Row>
        )}
        {/* No spot picked: anyone can see it's flexible (decided with the group). */}
        {!campusSpot && (
          <Row label={trip.direction === "FROM_CAMPUS" ? "Meeting spot" : "Campus drop-off"}>Flexible</Row>
        )}
        {isMine && trip.placeAddress && <Row label="Exact address">{trip.placeAddress} <span className="text-sm text-stone-600">(only you)</span></Row>}
        {trip.notes && <Row label="Notes">{trip.notes}</Row>}
        {isLateNight(trip, tz) && <p className="text-stone-700"><Ico as={Moon} className="mr-1" />Late night: safe-ride check-ins apply.</p>}
      </section>

      {/* Who posted it (not on your own trip: you know it's you) */}
      {!isMine && <section className="card flex gap-3">
        <Avatar src={trip.user.image} name={trip.user.firstName} size={56} />
        <div className="text-sm">
          <p className="font-semibold">
            {isMine ? "You" : trip.user.firstName}
            <ReliabilityScore score={shownScore(trip.user)} />
          </p>
        </div>
      </section>}

      {/* ── The ride this trip is in: the same card as everywhere else ── */}
      {pool && poolHasOthers && (
        <section className="space-y-2">
          <h2 className="font-semibold">{isMine ? "Your ride" : "Their ride"}</h2>
          <PoolCard home={user.school.shortName} pool={pool} timeZone={tz} isMember={isMine} meId={isMine ? user.id : undefined} />
        </section>
      )}
      {pendingForMe > 0 && (
        <Link href={`/pools/${pool!.id}`} className="card block border-amber-300 bg-amber-50 text-sm">
          <Ico as={UserPlus} className="mr-1" />{pendingForMe} student{pendingForMe === 1 ? " wants" : "s want"} to join your ride.{" "}
          <span className="font-semibold text-amber-800">Review →</span>
        </Link>
      )}
      {/* ── Rides I asked to join: the same card as the matches, marked "Request sent" ── */}
      {myRequests.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-semibold">Waiting to join</h2>
          {myRequests.map((r) => (
            <PoolCard key={r.id} home={user.school.shortName} pool={r.pool} timeZone={tz} requested />
          ))}
          <p className="hint">The organizer accepts or declines your request. We&apos;ll email you either way.</p>
        </section>
      )}

      {/* ── Owner: suggested matches ── */}
      {matches && (
        <section className="space-y-2">
          <h2 className="font-semibold">Suggested matches</h2>
          {otherMatches === 0 ? (
            <div className="card text-sm text-stone-600">
              {offerPool || offerTrip
                ? "No other matches right now."
                : matches.nearMisses.length > 0
                  ? "No rides that can take you yet."
                  : "No matches yet. A wider time window helps."}
            </div>
          ) : (
            <>
              {matches.pools.filter(({ pool: p }) => p !== offerPool).map(({ pool: p }) => (
                <PoolCard home={user.school.shortName} key={p.id} pool={p} timeZone={tz} note="Fits your trip" />
              ))}
              {matches.trips.filter((m) => m !== offerTrip).map((m) => {
                return (
                  <div key={m.trip.id} className="space-y-2">
                    <TripCard home={user.school.shortName} trip={m.trip} timeZone={tz} isMine={false} note={`Overlap ${formatWindow(m.window.start, m.window.end, tz)}`} />
                    <form action={requestToJoin} className="flex justify-end px-1">
                      <input type="hidden" name="myTripId" value={trip.id} />
                      <input type="hidden" name="targetTripId" value={m.trip.id} />
                      <button type="submit" className="btn-primary px-3 py-1.5 text-sm">Request to join</button>
                    </form>
                  </div>
                );
              })}
            </>
          )}
        </section>
      )}

      {/* ── Owner: same place and time, but something is in the way ── */}
      {matches && matches.nearMisses.length > 0 && (
        <section id="near-misses" className="scroll-mt-20 space-y-3">
          <div>
            <h2 className="section-title">Same time, but can&apos;t take you</h2>
            <p className="text-stone-600">These rides are going to the same place at the same time. Here&apos;s what&apos;s in the way.</p>
          </div>
          {matches.nearMisses.map((n) => (
            <div key={n.kind === "pool" ? n.pool.id : n.trip.id} className="space-y-2">
              {n.kind === "pool" ? (
                <PoolCard home={user.school.shortName} pool={n.pool} timeZone={tz} showDay />
              ) : (
                <TripCard home={user.school.shortName} trip={n.trip} timeZone={tz} isMine={false} showDay />
              )}
              <p className="flex gap-2 px-1 text-stone-800">
                <Ico as={Info} className="mt-1 shrink-0 text-amber-700" />
                <span>
                  {NEAR_MISS_TEXT[n.reason] ?? "This ride can't take you."}
                  {(n.reason === "no_way_to_pay" || n.reason === "app_split_required") && (
                    <>
                      {" "}
                      <Link href="/profile#pay" className="font-semibold text-brand-700 underline">Update how you pay</Link>
                    </>
                  )}
                </span>
              </p>
            </div>
          ))}
        </section>
      )}

      {/* ── Visitor: join this trip ── */}
      {!isMine && isActive && !poolHasOthers && (
        <JoinPanel
          groupTrips={joinTrips}
          carSize={pool?.carSize ?? (trip.wantsXl ? "XL" : "STANDARD")}
          myTrips={myFitting}
          target={{ targetTripId: trip.id }}
          postMatchingHref={matchingTripLink(
            { direction: trip.direction, earliest: trip.earliestDeparture, latest: trip.latestDeparture, hotspotSlug: trip.hotspot?.slug },
            tz,
          )}
          timeZone={tz}
        />
      )}

      {/* ── Owner: edit ── */}
      {isMine && isActive && !rideLeft && (
        <Link href={`/trips/${trip.id}/edit`} className="btn-secondary block w-full text-center">
          <Ico as={Pencil} className="mr-1" />Edit trip
        </Link>
      )}

      {/* ── Owner, riding with others: you leave the ride (you can't cancel it
          for everyone). Your trip stays posted afterwards. ── */}
      {isMine && isActive && poolHasOthers && !rideLeft && pool && (
        <Link href={`/pools/${pool.id}#leave`} className="card block text-sm font-semibold text-red-600">
          Leave this pool
        </Link>
      )}

      {/* ── Owner: cancel. Only when nobody else is riding with you. ── */}
      {isMine && isActive && !poolHasOthers && (
        <details className="card">
          <summary className="cursor-pointer text-sm font-semibold text-red-600">Cancel this trip</summary>
          <form action={cancelTrip} className="mt-3 space-y-2">
            <input type="hidden" name="tripId" value={trip.id} />
            <p className="text-sm text-stone-600">It&apos;ll be removed from Rides.</p>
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
      <span className="w-28 shrink-0 text-stone-600">{label}</span>
      <span className="text-stone-900">{children}</span>
    </div>
  );
}

/** "Maya", "Maya and Jordan", "Maya, Jordan and 2 more". */
function namesOf(names: (string | null)[]) {
  const n = names.map((x) => x ?? "A student");
  if (n.length <= 2) return n.join(" and ");
  return `${n.slice(0, 2).join(", ")} and ${n.length - 2} more`;
}

/** Why a ride at the same place and time can't take you, in plain words. */
const NEAR_MISS_TEXT: Partial<Record<string, string>> = {
  too_many_people: "Not enough seats left for you.",
  too_much_luggage: "There isn't room in the car for everyone's luggage.",
  no_way_to_pay: "You couldn't pay each other: you don't share Uber or a payment app (Venmo, Cash App or Zelle).",
  app_split_required: "Someone in this ride only splits the fare with Uber Split Fare, and your profile doesn't say you use Uber.",
};
