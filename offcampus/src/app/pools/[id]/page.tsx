import Link from "next/link";
import { ReliabilityScore } from "@/components/ReliabilityScore";
import { departureOf, shownScore } from "@/lib/reliability";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireProfile } from "@/lib/session";
import { formatDayLabel, formatTime, formatWindow, localTimeString } from "@/lib/time";
import { blockedUserIds, isLateNight, routeLabel } from "@/lib/trips";
import { approvedMembers, approvedTrips, joinClosesAt, LEAVE_REASONS, poolInclude, ridersIn } from "@/lib/pools";
import { compatibleTrips, matchingTripLink, myOpenTrips } from "@/lib/match-queries";
import { checkGroup } from "@/lib/matching";
import { seatsLeft } from "@/lib/vehicle";
import { Avatar } from "@/components/Avatar";
import { JoinPanel } from "@/components/JoinPanel";
import { pickupChoices } from "@/lib/pickup";
import { campusMeetingSpots, placeMeetingSpots } from "@/lib/meeting-spots";
import { leavePool, respondToRequest, setPickup } from "../actions";
import { chatSummary, previewOf } from "@/lib/chat";
import { POOL_ERRORS } from "../errors";
import { RideDonePanel } from "./RideDonePanel";
import { cancelTrip } from "@/app/trips/[id]/actions";
import { rideEventFor } from "@/lib/ride-event";
import { googleCalendarLink, outlookCalendarLink } from "@/lib/calendar";
import { MeetPanel } from "./MeetPanel";
import { completeFinishedPools, reportWindowOpen } from "@/lib/rides";
import { Car, ChevronRight, CircleCheck, Flag, Hourglass, MapPin, MessageCircle, Moon, Search, TriangleAlert } from "lucide-react";
import { Ico, CategoryIcon } from "@/components/icons";
import { SaveButton } from "@/components/SaveButton";
import { payAppNames } from "@/lib/profile-options";
import { FIND_EACH_OTHER_HERE, meetingMapUrl } from "@/lib/meetup";

type Search = { car?: string; handles?: string; error?: string; requested?: string; approved?: string; pickup?: string; booked?: string };

export default async function PoolPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Search> }) {
  const user = await requireProfile();
  const { id } = await params;
  const search = await searchParams;
  const tz = user.school.timezone;

  // Close any rides that have finished, so this page shows the right state.
  await completeFinishedPools(user.schoolId);
  const pool = await prisma.pool.findFirst({ where: { id, schoolId: user.schoolId }, include: poolInclude });
  if (!pool) notFound();

  const members = approvedMembers(pool);
  const blocked = await blockedUserIds(user.id);
  if (members.some((m) => blocked.includes(m.userId))) notFound();

  const me = pool.members.find((m) => m.userId === user.id);
  const isMember = me?.status === "APPROVED";
  const isOrganizer = pool.creatorId === user.id && isMember;
  const isRequested = me?.status === "REQUESTED";
  const isLive = pool.status === "OPEN" || pool.status === "FULL" || pool.status === "BOOKED";
  const isDone = pool.status === "COMPLETED";
  // An airport ride, either way (a changed or delayed flight is a reason to leave).
  const isAirport = pool.hotspot?.category === "AIRPORT";
  // Its leave time has passed: the group is on its way (or should be). It
  // counts as finished on its own a little later (finishesAt), so nobody has
  // to tap "We're done".
  const onTheWay = isLive && (pool.pickupTime ?? pool.windowEnd) <= new Date();
  // Riders can review each other from the leave time until RATING_DAYS after the ride.
  const canReview = departureOf(pool) <= new Date() && reportWindowOpen(pool.completedAt);
  // People I've already reviewed in this ride (one review each): no button for them.
  const reviewed = isMember
    ? (await prisma.report.findMany({ where: { reporterId: user.id, poolId: pool.id }, select: { targetUserId: true } })).flatMap((r) => (r.targetUserId ? [r.targetUserId] : []))
    : [];
  const canReviewMember = (m: { userId: string; noShowAt: Date | null }) =>
    m.userId !== user.id && !reviewed.includes(m.userId) && !m.noShowAt;
  const requests = pool.members.filter((m) => m.status === "REQUESTED" && m.trip);
  // My waiting request closes on its own at the pool's leave time, or at the
  // end of my own time window if that's sooner.
  const requestClosesAt = new Date(
    Math.min(joinClosesAt(pool).getTime(), me?.trip?.latestDeparture.getTime() ?? Number.POSITIVE_INFINITY),
  );

  const trips = approvedTrips(pool);
  const seats = seatsLeft(trips, pool.carSize);
  const { from, to } = routeLabel(pool.direction, pool.placeName, user.school.shortName);

  // Meeting spots the organizer can choose from: campus spots when leaving
  // campus, spots at the destination when coming back.
  const campusSpots = isOrganizer && pool.direction === "FROM_CAMPUS" ? await campusMeetingSpots(prisma, user.schoolId) : [];
  const placeSpots = isOrganizer && pool.direction === "TO_CAMPUS" ? await placeMeetingSpots(prisma, pool) : [];
  const choices = isOrganizer
    ? pickupChoices({
        direction: pool.direction,
        terminals: pool.hotspot?.terminals ?? [],
        campusSpots,
        placeSpots,
        suggestedSpotIds: trips.flatMap((t) => (t.campusSpotId ? [t.campusSpotId] : [])),
      })
    : [];
  // Which choice matches what's saved, so the form starts on it.
  const savedChoice = pool.pickupAuto
    ? "auto"
    : choices.find((c) => c.label.replace(" (a rider's pick)", "") === pool.pickupSpot)?.value ??
      choices.find((c) => c.value.startsWith("terminal:") && pool.pickupSpot?.includes(c.value.slice(9)))?.value ??
      (pool.pickupSpot ? "other" : "");
  const organizerName = pool.members.find((m) => m.userId === pool.creatorId)?.user.firstName ?? "The organizer";

  // Members only: the chat's last message (the chat itself is its own page, /messages/<id>).
  const chat = isMember ? await chatSummary(pool.id, user.id) : null;

  // After the ride, problems can be reported for RATING_DAYS days.
  const reportOpen = Boolean(pool.completedAt) && reportWindowOpen(pool.completedAt);


  // For visitors: which of my trips could join?
  const myFitting = !me || me.status === "LEFT" || me.status === "WITHDRAWN"
    ? compatibleTrips(await myOpenTrips(user.id), trips, pool.carSize)
    : [];

  // The one time everyone leaves (see autoPickupTime in lib/pickup.ts).
  const leaveAt = pool.pickupTime ?? pool.windowStart;
  // The same ride as a calendar event: leave time → estimated arrival.
  const rideEvent = rideEventFor(pool, user.school);

  return (
    <div className="space-y-4 pt-4">
      <Link href="/board" className="text-sm text-brand-600">← Rides</Link>
      {/* ── The leave time: the most important thing on this page, so it's first.
          A slim strip (not a huge block) so the route and people show without scrolling. ── */}
      <section className="rounded-2xl bg-brand-700 px-4 py-3 text-white shadow-sm" aria-label="Leave time">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold tracking-[0.15em] text-white/80 uppercase">{onTheWay || isDone ? "Left at" : "Leave at"}</p>
            <p className="text-3xl leading-tight font-bold tracking-tight">{formatTime(leaveAt, tz)}</p>
          </div>
          <p className="pb-1 text-lg font-semibold">{formatDayLabel(leaveAt, tz)}</p>
        </div>
        {/* Add to calendar: small links under the time. Members only, because
            the event has the meeting spot. The event's length is the estimated
            drive time at that hour (lib/ride-event.ts). */}
        {isMember && (isLive || isDone) && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-sm font-semibold" aria-label="Add to calendar">
            <span className="mr-0.5 font-normal text-white/80">Add to calendar:</span>
            <a href={googleCalendarLink(rideEvent)} target="_blank" rel="noreferrer" className="rounded-full bg-white/15 px-2.5 py-1 hover:bg-white/25">
              Google
            </a>
            <a href={`/api/pools/${pool.id}/calendar`} className="rounded-full bg-white/15 px-2.5 py-1 hover:bg-white/25">
              Apple
            </a>
            <a href={outlookCalendarLink(rideEvent)} target="_blank" rel="noreferrer" className="rounded-full bg-white/15 px-2.5 py-1 hover:bg-white/25">
              Outlook
            </a>
          </div>
        )}
        {/* Only say who picked the time when a person did (not OffCampus). */}
        {!pool.pickupTimeAuto && <p className="mt-2 text-sm text-white/75">Set by {organizerName}.</p>}
      </section>

      {search.error && (
        <div className="rounded-2xl bg-red-50 p-3 text-sm text-red-700">{POOL_ERRORS[search.error] ?? "Something went wrong."}</div>
      )}
      {search.requested && isRequested && (
        <div className="rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-800">
          <Ico as={CircleCheck} className="mr-1" />Request sent.
        </div>
      )}
      {search.approved && <div className="rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-800"><Ico as={CircleCheck} className="mr-1" />Accepted. They&apos;re in the ride.</div>}

      <div>
        <h1 className="text-2xl font-bold">
          <CategoryIcon category={pool.hotspot?.category} className="mr-1" />{from} → {to}
        </h1>
        {/* The popular place's exact street address. */}
        {pool.hotspot?.address && <p className="text-sm text-stone-600">{pool.hotspot.address}</p>}
        <p className="mt-1 text-sm">
          <span className={`rounded-full px-2 py-0.5 text-sm font-semibold ${isLive ? "bg-brand-100 text-brand-800" : "bg-stone-200 text-stone-700"}`}>
            {onTheWay ? (isMember ? "On the way" : "Closed") : pool.status === "OPEN" ? `${seats} seat${seats === 1 ? "" : "s"} left` : pool.status.toLowerCase()}
          </span>
          {isLateNight({ earliestDeparture: pool.windowStart, latestDeparture: pool.windowEnd }, tz) && (
            <span className="ml-2 rounded-full bg-stone-800 px-2 py-0.5 text-sm text-sandstone-light"><Ico as={Moon} className="mr-1" />Late night</span>
          )}
        </p>
      </div>

      {/* Who's riding. (No booking or price here: OffCampus only matches you.
          Once you've all met up, one of you calls the Uber or Lyft.) */}
      <section className="card py-3">
        <strong className="text-lg text-stone-900">{ridersIn(trips)} rider{ridersIn(trips) === 1 ? "" : "s"}</strong>
      </section>

      {/* Members */}
      <section id="riders" className="card scroll-mt-20 space-y-3">
        <h2 className="font-semibold">Riders</h2>
        {members.map((m) => (
          <div key={m.id} className="flex items-center gap-3 text-sm">
            <Avatar src={m.user.image} name={m.user.firstName} size={40} />
            <div className="flex-1">
              <p className="font-medium">
                {m.userId === user.id ? "You" : m.user.firstName}
                <ReliabilityScore score={shownScore(m.user)} />
                {m.userId === pool.creatorId && (
                  <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-sm text-amber-800">Organizer</span>
                )}
              </p>
              {/* Just what matters: how many and bags (reliability is the dot by the name). */}
              <p className="text-sm text-stone-600">
                {m.trip!.partySize > 1 && `${m.trip!.partySize} people · `}
                {m.trip!.largeBags} bag{m.trip!.largeBags === 1 ? "" : "s"}
                {m.trip!.airportTerminal && ` · ${m.trip!.airportTerminal}`}
              </p>
              {/* How they can pay each other back once they're in the car. */}
              {isMember && m.user.payApps.length > 0 && (
                <p className="text-sm text-stone-600">Can pay with: {payAppNames(m.user.payApps)}</p>
              )}
              {m.noShowAt && <p className="text-sm font-medium text-red-700"><Ico as={TriangleAlert} className="mr-1" />Reviewed as never showing up</p>}
              {/* Other riders: a Review button once the ride's leave time has
                  passed (never showed up, was late, didn't pay...; see /report). */}
              {isMember && canReview && canReviewMember(m) && (
                <Link href={`/report?user=${m.userId}&pool=${pool.id}`} className="mt-1 inline-block rounded-full border border-stone-300 bg-white px-3 py-1 text-sm font-medium text-stone-800 hover:border-brand-400">
                  Review {m.user.firstName}
                </Link>
              )}
            </div>
          </div>
        ))}
        {/* Riders who left: the ones still in can review them (not for a changed flight; see /report). */}
        {isMember &&
          pool.members
            .filter((m) => m.status === "LEFT" && canReviewMember(m) && m.leftAt && reportWindowOpen(m.leftAt) && m.leaveReason !== "flight_delayed")
            .map((m) => (
              <p key={m.id} className="flex flex-wrap items-center gap-2 text-sm text-stone-600">
                {m.user.firstName} left the pool.
                <Link href={`/report?user=${m.userId}&pool=${pool.id}`} className="rounded-full border border-stone-300 bg-white px-3 py-1 font-medium text-stone-800 hover:border-brand-400">
                  Review {m.user.firstName}
                </Link>
              </p>
            ))}
      </section>

      {/* Organizer: pending requests */}
      {isOrganizer && requests.length > 0 && (
        <section className="card space-y-3 border-amber-300">
          <h2 className="font-semibold">Requests to join ({requests.length})</h2>
          {requests.map((r) => {
            const result = checkGroup([...trips, r.trip!], pool.carSize);
            return (
              <div key={r.id} className="space-y-2 rounded-xl bg-stone-50 p-3 text-sm">
                <div className="flex items-center gap-3">
                  <Avatar src={r.user.image} name={r.user.firstName} size={36} />
                  <div>
                    <p className="font-medium">
                      {r.user.firstName}
                      <ReliabilityScore score={shownScore(r.user)} />
                    </p>
                    <p className="text-sm text-stone-600">
                      {r.trip!.partySize} {r.trip!.partySize === 1 ? "person" : "people"} · {r.trip!.largeBags} suitcase
                      {r.trip!.largeBags === 1 ? "" : "s"} · can leave {formatWindow(r.trip!.earliestDeparture, r.trip!.latestDeparture, tz)}
                      {r.trip!.airportTerminal && ` · ${r.trip!.airportTerminal}`}
                    </p>
                    {spotLabel(r.trip!) && (
                      <p className="text-sm text-stone-600">
                        {pool.direction === "FROM_CAMPUS" ? "Pickup" : "Drop-off"} preference: {spotLabel(r.trip!)}
                      </p>
                    )}
                  </div>
                </div>
                {/* Their optional note, e.g. "I can only leave at 3:30". */}
                {r.requestNote && (
                  <p className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-stone-800">
                    <span className="font-semibold">{r.user.firstName ?? "They"} wrote:</span> &ldquo;{r.requestNote}&rdquo;
                  </p>
                )}
                {result.ok ? (
                  <p className="text-sm text-stone-600">
                    Shared window {formatWindow(result.window.start, result.window.end, tz)}
                  </p>
                ) : (
                  <p className="text-sm text-red-600">No longer fits: {POOL_ERRORS[result.reason]}</p>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <form action={respondToRequest}>
                    <input type="hidden" name="memberId" value={r.id} />
                    <input type="hidden" name="decision" value="decline" />
                    <button type="submit" className="btn-secondary w-full py-2">Decline</button>
                  </form>
                  <form action={respondToRequest}>
                    <input type="hidden" name="memberId" value={r.id} />
                    <input type="hidden" name="decision" value="approve" />
                    <button type="submit" disabled={!result.ok} className="btn-primary w-full py-2">Accept</button>
                  </form>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* What I can do here */}
      {!isLive && !(isMember && isDone) ? (
        <div className="card text-sm text-stone-600">This pool is {pool.status.toLowerCase()}.</div>
      ) : isMember ? (
        <>
          {isDone && <div className="rounded-2xl bg-stone-100 p-3 text-sm"><Ico as={Flag} className="mr-1" />This ride is over.</div>}
          {/* ── How it works, said calmly (it's not a warning): OffCampus only
              matches people. You meet first, THEN one of you calls the Uber or Lyft. ── */}
          {/* After the leave time: say what happens now. */}
          {onTheWay && (
            <div className="card text-stone-800"><Ico as={Car} className="mr-1" />The ride has left.</div>
          )}
          {isLive && !onTheWay && members.length >= 2 && (
            <div className="card text-stone-800">
              <p>
                <strong>Please note:</strong> you&apos;ll meet your group at <strong>{pool.pickupSpot ?? "the meeting spot below"}</strong>{" "}
                {pool.pickupTime ? (
                  <>at <strong>{formatTime(pool.pickupTime, tz)}</strong></>
                ) : (
                  <>between <strong>{formatWindow(pool.windowStart, pool.windowEnd, tz)}</strong></>
                )}
                . Once everyone is there, one of you calls an Uber or Lyft.
              </p>
            </div>
          )}
          {/* (Delayed flights are explained only in the "Leave this pool" box below.) */}
          {/* ── Meeting spot: members only. Riders meet here in person, then one of them calls the car. ── */}
          <section className="card space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Meeting spot</h2>
            </div>

            {pool.pickupSpot ? (
              <div className="space-y-1 rounded-xl bg-brand-50 p-3">
                <p className="font-medium"><Ico as={MapPin} className="mr-1" />{pool.pickupSpot}</p>
                {pool.pickupNote && <p className="text-stone-700">{pool.pickupNote}</p>}
                <p className="text-stone-600">{FIND_EACH_OTHER_HERE}</p>
                {meetingMapUrl(pool) && (
                  <a href={meetingMapUrl(pool)!} target="_blank" rel="noreferrer" className="inline-block text-sm font-semibold text-brand-600 underline">
                    <Ico as={MapPin} className="mr-1" />Open in Maps ↗
                  </a>
                )}
              </div>
            ) : (
              <p className="text-stone-600">
                {isOrganizer ? "Set where you'll meet." : `${organizerName} picks the spot.`}
              </p>
            )}

            {/* Once a spot is set, changes happen in the group chat (not here). */}
            {pool.pickupSpot && isLive && (
              <p className="text-stone-700">
                Need to change the meeting spot? Please{" "}
                <Link href={`/messages/${pool.id}`} className="font-semibold text-brand-600 underline">message your pool</Link>.
              </p>
            )}
            {/* No spot yet (rare: the app usually picks one): the organizer sets it. */}
            {isOrganizer && isLive && !pool.pickupSpot && (
              <details className="rounded-xl border border-stone-200 p-3" open>
                <summary className="cursor-pointer font-semibold text-brand-700">Set meeting spot</summary>
                <form action={setPickup} className="mt-3 space-y-2">
                  <input type="hidden" name="poolId" value={pool.id} />
                  <label className="text-sm font-medium text-stone-600" htmlFor="spot">Where</label>
                  <select id="spot" name="spot" required defaultValue={savedChoice} className="input">
                    <option value="" disabled>Choose a spot…</option>
                    {choices.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                  {/* "Somewhere specific" needs BOTH: what to stand in front of, and the street. */}
                  <fieldset className="space-y-2 rounded-xl bg-stone-50 p-2">
                    <input
                      name="spotOther"
                      maxLength={80}
                      defaultValue={savedChoice === "other" ? pool.pickupSpot ?? "" : ""}
                      placeholder="In front of… e.g. Blue Bottle Coffee"
                      className="input"
                      aria-label="Landmark to meet in front of"
                    />
                    <input
                      name="spotStreet"
                      maxLength={60}
                      placeholder="Which street, e.g. Ramona St at University Ave"
                      className="input"
                      aria-label="Which street"
                    />
                  </fieldset>
                  <label className="text-sm font-medium text-stone-600" htmlFor="time">
                    Leave time (optional)
                  </label>
                  <input
                    id="time"
                    name="time"
                    type="time"
                    step={300}
                    defaultValue={pool.pickupTime && !pool.pickupTimeAuto ? localTimeString(pool.pickupTime, tz) : ""}
                    className="input"
                  />
                  <input
                    name="note"
                    maxLength={200}
                    placeholder="Extra detail (optional)"
                    className="input"
                    aria-label="Meeting spot note"
                  />
                  <SaveButton className="btn-primary w-full py-2">Save meeting spot</SaveButton>
                </form>
              </details>
            )}
          </section>

          {isLive && <MeetPanel pool={pool} meId={user.id} timeZone={tz} />}

          {isDone && <RideDonePanel pool={pool} meId={user.id} open={reportOpen} reviewed={reviewed} />}


          {/* The group chat opens as its own full-screen page. */}
          <Link href={`/messages/${pool.id}`} className="card flex items-center gap-3 py-3 transition hover:border-brand-300">
            <Ico as={MessageCircle} className="size-6 text-brand-600" />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-stone-900">Group chat</span>
              <span className={`block truncate ${chat?.unread ? "font-semibold text-stone-900" : "text-stone-600"}`}>
                {previewOf(chat?.last ?? null, user.id)}
              </span>
            </span>
            {chat?.unread ? (
              <span className="flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-brand-600 px-2 text-sm font-bold text-white">
                {chat.unread > 99 ? "99+" : chat.unread}
                <span className="sr-only"> unread</span>
              </span>
            ) : null}
            <Ico as={ChevronRight} className="text-stone-500" />
          </Link>
          {/* Two or more riders: you can only leave (the others keep the ride,
              and if you were the organizer, whoever joined next takes over).
              The only rider left: you cancel the whole ride instead. */}
          {isLive && !onTheWay && members.length === 1 && me?.tripId && (
            <details id="leave" className="card scroll-mt-20">
              <summary className="cursor-pointer text-sm font-semibold text-red-600">Cancel this pool</summary>
              {/* Same as cancelling the trip: the ride closes and anyone waiting to join is told. */}
              <form action={cancelTrip} className="mt-3 space-y-2">
                <input type="hidden" name="tripId" value={me.tripId} />
                <button type="submit" className="btn-secondary w-full border-red-300 text-red-700">Yes, cancel</button>
              </form>
            </details>
          )}
          {isLive && !onTheWay && members.length >= 2 && <details id="leave" className="card scroll-mt-20">
            <summary className="cursor-pointer text-sm font-semibold text-red-600">Leave this pool</summary>
            <form action={leavePool} className="mt-3 space-y-2">
              <input type="hidden" name="poolId" value={pool.id} />
              <label className="label" htmlFor="reason">Why are you leaving?</label>
              <select id="reason" name="reason" defaultValue={isAirport ? "flight_delayed" : "time_changed"} className="input">
                {Object.entries(LEAVE_REASONS)
                  .filter(([value]) => isAirport || value !== "flight_delayed")
                  .map(([value, r]) => (
                    <option key={value} value={value}>{r.label}</option>
                  ))}
              </select>
              {/* Just the reason and the button: no explanations here. */}
              <button type="submit" className="btn-secondary w-full border-red-300 text-red-700">Yes, leave</button>
            </form>
          </details>}
        </>
      ) : isRequested ? (
        <div className="card space-y-2 text-sm">
          <p><Ico as={Hourglass} className="mr-1" />Waiting for {pool.members.find((m) => m.userId === pool.creatorId)?.user.firstName ?? "the organizer"} to accept or decline.</p>
          {/* Nobody answers? It closes on its own (see closeDepartedPools in lib/rides.ts). */}
          <p className="text-stone-600">
            If they don&apos;t answer by {formatTime(requestClosesAt, tz)}{closeDayWords(formatDayLabel(requestClosesAt, tz))}, your request closes on its own and you&apos;ll get a message.
          </p>
          <form action={leavePool}>
            <input type="hidden" name="poolId" value={pool.id} />
            <button type="submit" className="btn-secondary w-full py-2">Withdraw request</button>
          </form>
        </div>
      ) : me?.status === "DECLINED" ? (
        // Requests still waiting when a ride leaves are closed automatically.
        <div className="card text-sm text-stone-600">
          {requestClosesAt <= new Date() ? "This pool closed before your request was accepted." : "The organizer declined your request."}
        </div>
      ) : pool.status === "OPEN" && joinClosesAt(pool) <= new Date() ? (
        // Its leave time has passed: nobody new can join.
        <div className="card text-sm text-stone-600">This pool is closed.</div>
      ) : pool.status === "OPEN" ? (
        <JoinPanel
          groupTrips={trips}
          carSize={pool.carSize}
          myTrips={myFitting}
          target={{ poolId: pool.id }}
          postMatchingHref={matchingTripLink(
            { direction: pool.direction, earliest: pool.windowStart, latest: pool.windowEnd, hotspotSlug: pool.hotspot?.slug },
            tz,
          )}
          timeZone={tz}
        />
      ) : (
        <div className="card text-sm text-stone-600">This pool is full.</div>
      )}
    </div>
  );
}

/** "" for today, " tomorrow", or " on Fri, Dec 12". */
function closeDayWords(label: string): string {
  if (label === "Today") return "";
  if (label === "Tomorrow") return " tomorrow";
  return ` on ${label}`;
}

/** A member's private campus spot, e.g. "Tresidder Union (by the bike racks)". */
function spotLabel(trip: { campusSpot: { name: string } | null; campusSpotNote: string | null }): string | null {
  if (trip.campusSpot) return trip.campusSpotNote ? `${trip.campusSpot.name} (${trip.campusSpotNote})` : trip.campusSpot.name;
  return trip.campusSpotNote;
}
