import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireProfile } from "@/lib/session";
import { formatDayLabel, formatTime, formatWindow, localTimeString } from "@/lib/time";
import { blockedUserIds, isLateNight, routeLabel } from "@/lib/trips";
import { approvedMembers, approvedTrips, poolInclude, ridersIn, shareFor } from "@/lib/pools";
import { compatibleTrips, matchingTripLink, myOpenTrips } from "@/lib/match-queries";
import { checkGroup } from "@/lib/matching";
import { CARS, fitsInOneCar, seatsLeft } from "@/lib/vehicle";
import { formatRange, XL_PRICE_FACTOR } from "@/lib/cost";
import { Avatar } from "@/components/Avatar";
import { JoinPanel } from "@/components/JoinPanel";
import { pickupChoices } from "@/lib/pickup";
import { campusMeetingSpots, placeMeetingSpots } from "@/lib/meeting-spots";
import { leavePool, respondToRequest, setCarSize, setPickup } from "../actions";
import { listMessages, MAX_MESSAGE_LENGTH } from "@/lib/chat";
import { MoneyPanel } from "./MoneyPanel";
import { PoolChat } from "./PoolChat";
import { POOL_ERRORS } from "../errors";
import { RatePanel } from "./RatePanel";
import { rideEventFor } from "@/lib/ride-event";
import { googleCalendarLink, outlookCalendarLink } from "@/lib/calendar";
import { MeetPanel } from "./MeetPanel";
import { meetOpensAt } from "@/lib/meetup";
import { reportNoShow } from "../ride-actions";
import { completeFinishedPools, RATING_DAYS, rideAgainLabel, rideAgainStats, trackRecordLabel, trackRecords } from "@/lib/rides";
import { cancelType, departureOf, FREE_CANCEL_HOURS } from "@/lib/reliability";
import { Car, CircleCheck, Clock, Flag, Hourglass, Lock, MapPin, Moon, Search, TriangleAlert } from "lucide-react";
import { Ico, CategoryIcon } from "@/components/icons";

type Search = { car?: string; handles?: string; error?: string; requested?: string; approved?: string; pickup?: string; booked?: string };

export default async function PoolPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Search> }) {
  const user = await requireProfile();
  const { id } = await params;
  const search = await searchParams;
  const tz = user.school.timezone;
  const campus = { lat: user.school.campusLat, lng: user.school.campusLng };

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
  const started = pool.windowStart <= new Date();
  const requests = pool.members.filter((m) => m.status === "REQUESTED" && m.trip);

  const trips = approvedTrips(pool);
  const seats = seatsLeft(trips, pool.carSize);
  // Organizer or booker can switch regular car ↔ UberXL before booking.
  // Back to regular only if everyone still fits in one.
  const canChooseCar =
    isMember &&
    (pool.status === "OPEN" || pool.status === "FULL") &&
    (isOrganizer || pool.bookerId === user.id) &&
    (pool.carSize === "STANDARD" || (fitsInOneCar(trips, "STANDARD").ok && !trips.some((t) => t.wantsXl)));
  const { perPerson, fare } = shareFor(trips, campus, pool.carSize);
  const { from, to } = routeLabel(pool.direction, pool.placeName);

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

  // Members only: chat history, and (for the booker) the phone numbers riders
  // chose to share for Uber Split Fare.
  const messages = isMember ? await listMessages(pool.id) : [];
  const phones = new Map<string, string>();
  if (isMember && pool.bookerId === user.id) {
    const sharing = await prisma.user.findMany({
      where: { memberships: { some: { poolId: pool.id, status: "APPROVED", sharePhone: true } }, phone: { not: null } },
      select: { id: true, phone: true },
    });
    for (const u of sharing) phones.set(u.id, u.phone!);
  }
  // The booker's Venmo / Cash App / Zelle from their last ride, to prefill
  // the boxes here (they still tap Save; nothing is shared until then).
  const savedHandles =
    isMember && pool.bookerId === user.id && !pool.payVenmo && !pool.payCashtag && !pool.payZelle
      ? await prisma.pool.findFirst({
          where: { bookerId: user.id, id: { not: pool.id }, OR: [{ payVenmo: { not: null } }, { payCashtag: { not: null } }, { payZelle: { not: null } }] },
          orderBy: { updatedAt: "desc" },
          select: { payVenmo: true, payCashtag: true, payZelle: true },
        })
      : null;

  // "Would ride again" totals for everyone shown on this page.
  const stats = await rideAgainStats(pool.members.map((m) => m.userId));
  // Track records: rides taken, no-shows and unpaid shares (counts only, no comments).
  const records = await trackRecords(pool.members.map((m) => m.userId));
  // My own ratings, after a completed ride.
  const myRatings = new Map<string, boolean>();
  if (isMember && isDone) {
    const rows = await prisma.rating.findMany({ where: { poolId: pool.id, raterId: user.id } });
    for (const r of rows) myRatings.set(r.rateeId, r.wouldRideAgain);
  }
  const ratingOpen = Boolean(pool.completedAt && Date.now() - pool.completedAt.getTime() < RATING_DAYS * 86_400_000);

  // What leaving would cost me right now.
  const leaveCost = isMember ? cancelType({ othersInPool: members.length - 1, departure: departureOf(pool) }) : null;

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
      {/* ── The leave time: the most important thing on this page, so it's first and big ── */}
      <section className="rounded-3xl bg-brand-700 px-5 py-6 text-center text-white shadow-md" aria-label="Leave time">
        <p className="text-xs font-semibold tracking-[0.2em] text-white/80 uppercase">Leave at</p>
        <p className="mt-1 text-6xl leading-none font-bold tracking-tight">{formatTime(leaveAt, tz)}</p>
        <p className="mt-2 text-xl font-semibold">{formatDayLabel(leaveAt, tz)}</p>
        {/* Add to calendar: small "+" buttons right under the date. Members only,
            because the event has the meeting spot. The event's length is the
            estimated drive time at that hour (lib/ride-event.ts). */}
        {isMember && (isLive || isDone) && (
          <div className="mt-3 flex flex-wrap justify-center gap-2 text-xs font-semibold" aria-label="Add to calendar">
            <a href={googleCalendarLink(rideEvent)} target="_blank" rel="noreferrer" className="rounded-full bg-white/15 px-3 py-1.5 hover:bg-white/25">
              + Google Calendar
            </a>
            <a href={`/api/pools/${pool.id}/calendar`} className="rounded-full bg-white/15 px-3 py-1.5 hover:bg-white/25">
              + Apple Calendar
            </a>
            <a href={outlookCalendarLink(rideEvent)} target="_blank" rel="noreferrer" className="rounded-full bg-white/15 px-3 py-1.5 hover:bg-white/25">
              + Outlook
            </a>
          </div>
        )}
        {/* Only say who picked the time when a person did (not OffCampus). */}
        {!pool.pickupTimeAuto && <p className="mt-3 text-xs text-white/75">Set by {organizerName}.</p>}
      </section>

      {search.error && (
        <div className="rounded-2xl bg-red-50 p-3 text-sm text-red-700">{POOL_ERRORS[search.error] ?? "Something went wrong."}</div>
      )}
      {search.requested && isRequested && (
        <div className="rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-800">
          <Ico as={CircleCheck} className="mr-1" />Request sent. You&apos;re in once the organizer approves.
        </div>
      )}
      {search.booked && isMember && (
        <div className="rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-800"><Ico as={CircleCheck} className="mr-1" />Marked as booked. Your pool was told.</div>
      )}
      {search.handles && (
        <div className="rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-800">
          <Ico as={CircleCheck} className="mr-1" />Saved. Riders paying you directly will see these.
        </div>
      )}
      {search.car && (
        <div className="rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-800">
          <Ico as={CircleCheck} className="mr-1" />Car changed. Everyone in the pool chat was told.
        </div>
      )}
      {search.approved && <div className="rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-800"><Ico as={CircleCheck} className="mr-1" />Approved.</div>}

      <div>
        <h1 className="text-2xl font-bold">
          <CategoryIcon category={pool.hotspot?.category} className="mr-1" />{from} → {to}
        </h1>
        <p className="mt-1 text-sm">
          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${isLive ? "bg-brand-100 text-brand-800" : "bg-stone-200 text-stone-700"}`}>
            {pool.status === "OPEN" ? `${seats} seat${seats === 1 ? "" : "s"} left` : pool.status.toLowerCase()}
          </span>
          {isLateNight({ earliestDeparture: pool.windowStart, latestDeparture: pool.windowEnd }, tz) && (
            <span className="ml-2 rounded-full bg-stone-800 px-2 py-0.5 text-xs text-sandstone-light"><Ico as={Moon} className="mr-1" />Late night</span>
          )}
        </p>
      </div>

      {/* Cost, and which car: regular (4 riders) or UberXL (6 riders) */}
      <section className="card space-y-2 text-sm">
        <p>
          Estimated <strong>{formatRange(perPerson)} per person</strong> for {ridersIn(trips)} rider{ridersIn(trips) === 1 ? "" : "s"}
        </p>
        <p className="hint">
          {fare.source === "riders" ? "From riders' fare quotes" : "Rough estimate by distance"}. Uber/Lyft sets the real price.
        </p>
        <div className="flex items-center justify-between gap-2 border-t border-stone-100 pt-2">
          <p>
            <Ico as={Car} className="mr-1" />
            <strong>{CARS[pool.carSize].name}</strong> · up to {CARS[pool.carSize].passengers} riders
          </p>
          {canChooseCar && (
            <form action={setCarSize}>
              <input type="hidden" name="poolId" value={pool.id} />
              <input type="hidden" name="size" value={pool.carSize === "XL" ? "STANDARD" : "XL"} />
              <button type="submit" className="btn-secondary px-3 py-1.5 text-xs whitespace-nowrap">
                {pool.carSize === "XL" ? "Switch to regular car" : "Switch to UberXL"}
              </button>
            </form>
          )}
        </div>
        {canChooseCar && pool.carSize === "STANDARD" && (
          <p className="hint">
            An UberXL fits {CARS.XL.passengers} riders and more suitcases. It costs about {XL_PRICE_FACTOR}× as much, but
            the fare is split more ways.
          </p>
        )}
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
                {m.user.classYear && <span className="font-normal text-stone-500"> · {m.user.classYear}</span>}
                {m.userId === pool.creatorId && (
                  <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">Organizer</span>
                )}
              </p>
              <p className="text-xs text-stone-500">
                {m.trip!.partySize} {m.trip!.partySize === 1 ? "person" : "people"} · {m.trip!.largeBags} suitcase
                {m.trip!.largeBags === 1 ? "" : "s"} · can leave {formatWindow(m.trip!.earliestDeparture, m.trip!.latestDeparture, tz)} ·
                reliability {m.user.reliabilityScore}
                {m.trip!.airportTerminal && ` · ${m.trip!.airportTerminal}`}
              </p>
              <p className="text-xs text-stone-500">{trackRecordLabel(records.get(m.userId))}</p>
              {rideAgainLabel(stats.get(m.userId)) && <p className="text-xs text-stone-500">{rideAgainLabel(stats.get(m.userId))}</p>}
              {m.noShowAt && <p className="text-xs font-medium text-red-700"><Ico as={TriangleAlert} className="mr-1" />Reported as a no-show</p>}
              {/* Other members: report, or say they never showed up */}
              {isMember && m.userId !== user.id && (
                <div className="mt-1 flex flex-wrap gap-3 text-xs">
                  <Link href={`/report?user=${m.userId}&pool=${pool.id}`} className="text-stone-500 underline">Report or block</Link>
                  {/* Hidden once they've checked in at the meeting spot or confirmed pickup. */}
                  {(isLive || isDone) && started && !m.noShowAt && !m.pickupConfirmedAt && !m.atMeetingSpotAt && (
                    <details className="w-full">
                      <summary className="cursor-pointer text-red-600 underline">Didn&apos;t show up</summary>
                      <form action={reportNoShow} className="mt-2 space-y-2">
                        <input type="hidden" name="poolId" value={pool.id} />
                        <input type="hidden" name="memberId" value={m.id} />
                        <textarea
                          name="note"
                          maxLength={500}
                          rows={2}
                          className="input"
                          placeholder="What happened? (optional)"
                          aria-label="What happened"
                        />
                        <p className="hint">Only moderators see this note. Others see the no-show count.</p>
                        <button type="submit" className="btn-secondary py-1.5 text-xs text-red-700">Report no-show</button>
                      </form>
                    </details>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
      </section>

      {/* Organizer: pending requests */}
      {isOrganizer && requests.length > 0 && (
        <section className="card space-y-3 border-amber-300">
          <h2 className="font-semibold">Requests to join ({requests.length})</h2>
          {requests.map((r) => {
            const result = checkGroup([...trips, r.trip!], pool.carSize);
            const after = shareFor([...trips, r.trip!], campus, pool.carSize).perPerson;
            return (
              <div key={r.id} className="space-y-2 rounded-xl bg-stone-50 p-3 text-sm">
                <div className="flex items-center gap-3">
                  <Avatar src={r.user.image} name={r.user.firstName} size={36} />
                  <div>
                    <p className="font-medium">
                      {r.user.firstName} <span className="font-normal text-stone-500">· {r.user.classYear} · reliability {r.user.reliabilityScore}</span>
                    </p>
                    <p className="text-xs text-stone-500">
                      {r.trip!.partySize} {r.trip!.partySize === 1 ? "person" : "people"} · {r.trip!.largeBags} suitcase
                      {r.trip!.largeBags === 1 ? "" : "s"} · can leave {formatWindow(r.trip!.earliestDeparture, r.trip!.latestDeparture, tz)}
                      {r.trip!.airportTerminal && ` · ${r.trip!.airportTerminal}`}
                    </p>
                    <p className="text-xs text-stone-500">{trackRecordLabel(records.get(r.userId))}</p>
                    {rideAgainLabel(stats.get(r.userId)) && <p className="text-xs text-stone-500">{rideAgainLabel(stats.get(r.userId))}</p>}
                    {spotLabel(r.trip!) && (
                      <p className="text-xs text-stone-500">
                        {pool.direction === "FROM_CAMPUS" ? "Pickup" : "Drop-off"} preference: {spotLabel(r.trip!)}
                      </p>
                    )}
                  </div>
                </div>
                {result.ok ? (
                  <p className="text-xs text-stone-600">
                    Shared window {formatWindow(result.window.start, result.window.end, tz)} · about {formatRange(after)} each
                  </p>
                ) : (
                  <p className="text-xs text-red-600">No longer fits: {POOL_ERRORS[result.reason]}</p>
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
                    <button type="submit" disabled={!result.ok} className="btn-primary w-full py-2">Approve</button>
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
          {/* ── Meeting spot: members only. Riders meet here in person, then one books the car. ── */}
          <section className="card space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Meeting spot</h2>
              <span className="text-xs text-stone-400"><Ico as={Lock} className="mr-1" />Pool only</span>
            </div>

            {pool.pickupSpot ? (
              <div className="space-y-1 rounded-xl bg-brand-50 p-3">
                <p className="font-medium"><Ico as={MapPin} className="mr-1" />{pool.pickupSpot}</p>
                {pool.pickupNote && <p className="text-stone-700">{pool.pickupNote}</p>}
                {pool.pickupAuto && (
                  <p className="text-xs text-stone-500">
                    Picked from riders&apos; preferences.{isOrganizer ? " You can change it below." : ` ${organizerName} can change it.`}
                  </p>
                )}
                <p className="text-stone-700">
                  <Ico as={Clock} className="mr-1" />{pool.pickupTime ? `${formatDayLabel(pool.pickupTime, tz)} at ${formatTime(pool.pickupTime, tz)}` : "Time not set yet"}
                </p>
                {pool.pickupLat != null && pool.pickupLng != null && (
                  <a
                    href={`https://www.openstreetmap.org/?mlat=${pool.pickupLat}&mlon=${pool.pickupLng}#map=18/${pool.pickupLat}/${pool.pickupLng}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-semibold text-brand-600"
                  >
                    Open map ↗
                  </a>
                )}
              </div>
            ) : (
              <p className="text-stone-600">
                {isOrganizer ? "Choose where and when everyone meets. Book the car once you're all there." : `${organizerName} will choose the meeting spot and time.`}
              </p>
            )}

            {/* Everyone's stops: pickup preferences when leaving, drop-offs when coming back */}
            <ul className="space-y-1 text-xs text-stone-600">
              {members.map((m) => {
                const campusSpot = spotLabel(m.trip!);
                const who = m.userId === user.id ? "You" : m.user.firstName;
                return pool.direction === "FROM_CAMPUS" ? (
                  <li key={m.id}>
                    <strong>{who}</strong>: would meet at {campusSpot ?? "no preference"}
                    {m.trip!.airportTerminal && ` → drop-off at ${m.trip!.airportTerminal}`}
                  </li>
                ) : (
                  <li key={m.id}>
                    <strong>{who}</strong>: {m.trip!.airportTerminal ? `arriving at ${m.trip!.airportTerminal}` : "arrival terminal not set"}
                    {` → drop-off ${campusSpot ?? "anywhere on campus"}`}
                  </li>
                );
              })}
            </ul>

            {isOrganizer && isLive && (
              <details className="rounded-xl border border-stone-200 p-3" open={!pool.pickupSpot}>
                <summary className="cursor-pointer font-semibold text-brand-700">
                  {pool.pickupSpot ? "Change meeting spot" : "Set meeting spot"}
                </summary>
                <form action={setPickup} className="mt-3 space-y-2">
                  <input type="hidden" name="poolId" value={pool.id} />
                  <label className="text-xs font-medium text-stone-600" htmlFor="spot">Where</label>
                  <select id="spot" name="spot" required defaultValue={savedChoice} className="input">
                    <option value="" disabled>Choose a spot…</option>
                    {choices.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                  {/* "Somewhere specific" needs BOTH: what to stand in front of, and the street. */}
                  <fieldset className="space-y-2 rounded-xl bg-stone-50 p-2">
                    <legend className="px-1 text-xs text-stone-500">Only for &ldquo;Somewhere specific&rdquo;</legend>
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
                      placeholder="Street the car stops on, e.g. Ramona St at University Ave"
                      className="input"
                      aria-label="Street the car stops on"
                    />
                  </fieldset>
                  <label className="text-xs font-medium text-stone-600" htmlFor="time">
                    Leave time ({formatWindow(pool.windowStart, pool.windowEnd, tz)})
                  </label>
                  <input
                    id="time"
                    name="time"
                    type="time"
                    step={300}
                    defaultValue={pool.pickupTime && !pool.pickupTimeAuto ? localTimeString(pool.pickupTime, tz) : ""}
                    className="input"
                  />
                  <p className="hint">Leave blank and OffCampus picks the first time everyone can make.</p>
                  <input
                    name="note"
                    maxLength={200}
                    placeholder="Extra detail (optional)"
                    className="input"
                    aria-label="Meeting spot note"
                  />
                  <p className="hint">A public spot where Uber and Lyft can pull over. No room numbers.</p>
                  <button type="submit" className="btn-primary w-full py-2">Save meeting spot</button>
                </form>
              </details>
            )}
          </section>

          {isLive && <MeetPanel pool={pool} meId={user.id} timeZone={tz} />}

          {isDone && <RatePanel pool={pool} meId={user.id} myRatings={myRatings} open={ratingOpen} />}

          <MoneyPanel
            pool={pool}
            meId={user.id}
            myPhone={user.phone}
            phones={phones}
            savedHandles={savedHandles}
            campus={{ ...campus, label: user.school.campusLabel }}
          />

          <PoolChat
            poolId={pool.id}
            meId={user.id}
            initialMessages={messages}
            timeZone={tz}
            canSend={isLive}
            maxLength={MAX_MESSAGE_LENGTH}
            pinned={pool.pickupSpot ? `Meeting spot: ${pool.pickupSpot}${pool.pickupNote ? `. ${pool.pickupNote}` : ""}` : null}
            showQuickReplies={isLive && Date.now() >= meetOpensAt(pool).getTime()}
          />
          {isLive && <details className="card">
            <summary className="cursor-pointer text-sm font-semibold text-red-600">Leave this pool</summary>
            <form action={leavePool} className="mt-3 space-y-2">
              <input type="hidden" name="poolId" value={pool.id} />
              {leaveCost === "LATE_CANCEL" && (
                <p className="rounded-xl bg-red-50 p-2 text-sm text-red-800">
                  Less than {FREE_CANCEL_HOURS} hours to go: leaving now is a <strong>late cancel</strong> (−10 reliability).
                </p>
              )}
              {leaveCost === "ON_TIME_CANCEL" && (
                <p className="text-xs text-emerald-700">Free to leave: more than {FREE_CANCEL_HOURS} hours to go.</p>
              )}
              <p className="text-sm text-stone-600">
                {pool.status === "BOOKED" && (
                  <strong className="block text-red-700">
                    The ride is booked. Tell the pool in chat first: the booker may still be charged for your seat.
                  </strong>
                )}
                Your trip goes back into Rides.{" "}
                {members.length > 1 ? "The others stay in the pool." : "The pool will close."}
              </p>
              <button type="submit" className="btn-secondary w-full border-red-300 text-red-700">Yes, leave</button>
            </form>
          </details>}
        </>
      ) : isRequested ? (
        <div className="card space-y-2 text-sm">
          <p><Ico as={Hourglass} className="mr-1" />Waiting for {pool.members.find((m) => m.userId === pool.creatorId)?.user.firstName ?? "the organizer"} to approve your request.</p>
          <form action={leavePool}>
            <input type="hidden" name="poolId" value={pool.id} />
            <button type="submit" className="btn-secondary w-full py-2">Withdraw request</button>
          </form>
        </div>
      ) : me?.status === "DECLINED" ? (
        <div className="card text-sm text-stone-600">The organizer declined your request.</div>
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
          campus={campus}
        />
      ) : (
        <div className="card text-sm text-stone-600">This pool is full.</div>
      )}
    </div>
  );
}

/** A member's private campus spot, e.g. "Tresidder Union (by the bike racks)". */
function spotLabel(trip: { campusSpot: { name: string } | null; campusSpotNote: string | null }): string | null {
  if (trip.campusSpot) return trip.campusSpotNote ? `${trip.campusSpot.name} (${trip.campusSpotNote})` : trip.campusSpot.name;
  return trip.campusSpotNote;
}
