import Link from "next/link";
import { ReliabilityDot } from "@/components/ReliabilityDot";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireProfile } from "@/lib/session";
import { formatDayLabel, formatTime, formatWindow, localTimeString } from "@/lib/time";
import { blockedUserIds, isLateNight, routeLabel } from "@/lib/trips";
import { approvedMembers, approvedTrips, poolInclude, ridersIn, shareFor } from "@/lib/pools";
import { compatibleTrips, matchingTripLink, myOpenTrips } from "@/lib/match-queries";
import { checkGroup } from "@/lib/matching";
import { CARS, fitsInOneCar, seatsLeft } from "@/lib/vehicle";
import { formatRange } from "@/lib/cost";
import { Avatar } from "@/components/Avatar";
import { JoinPanel } from "@/components/JoinPanel";
import { pickupChoices } from "@/lib/pickup";
import { campusMeetingSpots, placeMeetingSpots } from "@/lib/meeting-spots";
import { leavePool, respondToRequest, setCarSize, setPickup } from "../actions";
import { chatSummary, previewOf } from "@/lib/chat";
import { MoneyPanel } from "./MoneyPanel";
import { POOL_ERRORS } from "../errors";
import { RatePanel } from "./RatePanel";
import { rideEventFor } from "@/lib/ride-event";
import { googleCalendarLink, outlookCalendarLink } from "@/lib/calendar";
import { MeetPanel } from "./MeetPanel";
import { reportNoShow } from "../ride-actions";
import { completeFinishedPools, RATING_DAYS, rideAgainLabel, rideAgainStats, trackRecordLabel, trackRecords } from "@/lib/rides";
import { cancelType, departureOf } from "@/lib/reliability";
import { Car, ChevronRight, CircleCheck, Flag, Hourglass, MapPin, MessageCircle, Moon, Search, TriangleAlert } from "lucide-react";
import { Ico, CategoryIcon } from "@/components/icons";
import { SaveButton } from "@/components/SaveButton";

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
  const { perPerson } = shareFor(trips, campus, pool.carSize);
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

  // Members only: the chat's last message (the chat itself is its own page,
  // /messages/<id>), and (for the booker) the phone numbers riders chose to
  // share for Uber Split Fare.
  const chat = isMember ? await chatSummary(pool.id, user.id) : null;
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
      {/* ── The leave time: the most important thing on this page, so it's first.
          A slim strip (not a huge block) so the route and people show without scrolling. ── */}
      <section className="rounded-2xl bg-brand-700 px-4 py-3 text-white shadow-sm" aria-label="Leave time">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold tracking-[0.15em] text-white/80 uppercase">Leave at</p>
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
      {search.booked && isMember && (
        <div className="rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-800"><Ico as={CircleCheck} className="mr-1" />Booked. Your pool was told.</div>
      )}
      {search.approved && <div className="rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-800"><Ico as={CircleCheck} className="mr-1" />Approved.</div>}

      <div>
        <h1 className="text-2xl font-bold">
          <CategoryIcon category={pool.hotspot?.category} className="mr-1" />{from} → {to}
        </h1>
        <p className="mt-1 text-sm">
          <span className={`rounded-full px-2 py-0.5 text-sm font-semibold ${isLive ? "bg-brand-100 text-brand-800" : "bg-stone-200 text-stone-700"}`}>
            {pool.status === "OPEN" ? `${seats} seat${seats === 1 ? "" : "s"} left` : pool.status.toLowerCase()}
          </span>
          {isLateNight({ earliestDeparture: pool.windowStart, latestDeparture: pool.windowEnd }, tz) && (
            <span className="ml-2 rounded-full bg-stone-800 px-2 py-0.5 text-sm text-sandstone-light"><Ico as={Moon} className="mr-1" />Late night</span>
          )}
        </p>
      </div>

      {/* Cost (an estimate) and the car, in one short row. */}
      <section className="card flex flex-wrap items-center justify-between gap-2 py-3">
        <p>
          <strong className="text-lg text-stone-900">~{formatRange(perPerson)}</strong> each · {ridersIn(trips)} rider{ridersIn(trips) === 1 ? "" : "s"}
        </p>
        <div className="flex items-center gap-2 text-stone-700">
          <span><Ico as={Car} className="mr-1" />{CARS[pool.carSize].name}</span>
          {canChooseCar && (
            <form action={setCarSize}>
              <input type="hidden" name="poolId" value={pool.id} />
              <input type="hidden" name="size" value={pool.carSize === "XL" ? "STANDARD" : "XL"} />
              <button type="submit" className="text-sm font-semibold text-brand-600 underline whitespace-nowrap">
                {pool.carSize === "XL" ? "Use regular" : "Use XL"}
              </button>
            </form>
          )}
        </div>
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
                <ReliabilityDot score={m.user.reliabilityScore} className="mx-1" />
                {m.user.classYear && <span className="font-normal text-stone-600"> · {m.user.classYear}</span>}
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
              {m.noShowAt && <p className="text-sm font-medium text-red-700"><Ico as={TriangleAlert} className="mr-1" />Reported as a no-show</p>}
              {/* Other members: report, or say they never showed up */}
              {isMember && m.userId !== user.id && (
                <div className="mt-1 flex flex-wrap gap-3 text-sm">
                  <Link href={`/report?user=${m.userId}&pool=${pool.id}`} className="text-stone-600 underline">Report</Link>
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
                        <button type="submit" className="btn-secondary py-1.5 text-sm text-red-700">Report no-show</button>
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
                      {r.user.firstName}
                      <ReliabilityDot score={r.user.reliabilityScore} className="mx-1" />
                      {r.user.classYear && <span className="font-normal text-stone-600"> · {r.user.classYear}</span>}
                    </p>
                    <p className="text-sm text-stone-600">
                      {r.trip!.partySize} {r.trip!.partySize === 1 ? "person" : "people"} · {r.trip!.largeBags} suitcase
                      {r.trip!.largeBags === 1 ? "" : "s"} · can leave {formatWindow(r.trip!.earliestDeparture, r.trip!.latestDeparture, tz)}
                      {r.trip!.airportTerminal && ` · ${r.trip!.airportTerminal}`}
                    </p>
                    <p className="text-sm text-stone-600">{trackRecordLabel(records.get(r.userId))}</p>
                    {rideAgainLabel(stats.get(r.userId)) && <p className="text-sm text-stone-600">{rideAgainLabel(stats.get(r.userId))}</p>}
                    {spotLabel(r.trip!) && (
                      <p className="text-sm text-stone-600">
                        {pool.direction === "FROM_CAMPUS" ? "Pickup" : "Drop-off"} preference: {spotLabel(r.trip!)}
                      </p>
                    )}
                  </div>
                </div>
                {result.ok ? (
                  <p className="text-sm text-stone-600">
                    Shared window {formatWindow(result.window.start, result.window.end, tz)} · about {formatRange(after)} each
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
            </div>

            {pool.pickupSpot ? (
              <div className="space-y-1 rounded-xl bg-brand-50 p-3">
                <p className="font-medium"><Ico as={MapPin} className="mr-1" />{pool.pickupSpot}</p>
                {pool.pickupNote && <p className="text-stone-700">{pool.pickupNote}</p>}
                {pool.pickupLat != null && pool.pickupLng != null && (
                  <a
                    href={`https://www.openstreetmap.org/?mlat=${pool.pickupLat}&mlon=${pool.pickupLng}#map=18/${pool.pickupLat}/${pool.pickupLng}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm font-semibold text-brand-600"
                  >
                    Open map ↗
                  </a>
                )}
              </div>
            ) : (
              <p className="text-stone-600">
                {isOrganizer ? "Set where you'll meet." : `${organizerName} picks the spot.`}
              </p>
            )}

            {isOrganizer && isLive && (
              <details className="rounded-xl border border-stone-200 p-3" open={!pool.pickupSpot}>
                <summary className="cursor-pointer font-semibold text-brand-700">
                  {pool.pickupSpot ? "Change meeting spot" : "Set meeting spot"}
                </summary>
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
                      placeholder="Street the car stops on, e.g. Ramona St at University Ave"
                      className="input"
                      aria-label="Street the car stops on"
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

          {isDone && <RatePanel pool={pool} meId={user.id} myRatings={myRatings} open={ratingOpen} />}

          <MoneyPanel
            pool={pool}
            meId={user.id}
            myPhone={user.phone}
            phones={phones}
            savedHandles={savedHandles}
            campus={{ ...campus, label: user.school.campusLabel }}
          />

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
          {isLive && <details className="card">
            <summary className="cursor-pointer text-sm font-semibold text-red-600">Leave this pool</summary>
            <form action={leavePool} className="mt-3 space-y-2">
              <input type="hidden" name="poolId" value={pool.id} />
              {leaveCost === "LATE_CANCEL" && (
                <p className="rounded-xl bg-red-50 p-2 text-sm text-red-800">
                  <strong>Late cancel</strong>: −10 reliability.
                </p>
              )}
              {leaveCost === "ON_TIME_CANCEL" && (
                <p className="text-sm text-emerald-700">Free to leave.</p>
              )}
              {pool.status === "BOOKED" && (
                <p className="text-sm font-semibold text-red-700">Already booked. Tell the pool in chat first.</p>
              )}
              <button type="submit" className="btn-secondary w-full border-red-300 text-red-700">Yes, leave</button>
            </form>
          </details>}
        </>
      ) : isRequested ? (
        <div className="card space-y-2 text-sm">
          <p><Ico as={Hourglass} className="mr-1" />Waiting for {pool.members.find((m) => m.userId === pool.creatorId)?.user.firstName ?? "the organizer"} to approve.</p>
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
