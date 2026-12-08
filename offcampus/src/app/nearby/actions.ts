"use server";

// "Near me" (live): start looking for a ride back to campus, see who else is
// looking close by right now, stop looking. Rules and privacy: lib/nearby.ts.
//
// Starting to look makes a short trip for you ("leaving in the next N
// minutes" from where you are, back to campus). Asking someone to ride
// together then uses the normal request / pool / chat / fare split.
import { NEAR_ME_ENABLED } from "@/lib/features";
import { shownScore } from "@/lib/reliability";
import { prisma } from "@/lib/db";
import { requireProfile } from "@/lib/session";
import { blockedUserIds } from "@/lib/trips";
import { approvedMembers, approvedTrips, canJoin, findPoolForTrip, removeTripFromPools } from "@/lib/pools";
import { openPools } from "@/lib/match-queries";
import { poolVisibleTo, visibleTripsWhere } from "@/lib/visibility";
import { seatsLeft } from "@/lib/vehicle";
import { formatTime, formatWindow } from "@/lib/time";
import { checkGroup, MIN_OVERLAP_MINUTES } from "@/lib/matching";
import { listHotspots } from "@/lib/hotspots";
import { haversineKm } from "@/lib/geo";
import { isRateLimited } from "@/lib/rate-limit";
import { queueNotifications } from "@/lib/notify";
import {
  distanceLabel,
  isClose,
  isOnCampus,
  isValidLocation,
  minutesLeft,
  parseRadiusKm,
  parseWait,
  placeAt,
  radiusMiles,
  roundLocation,
} from "@/lib/nearby";

type User = Awaited<ReturnType<typeof requireProfile>>;

/** Another student looking right now (plain data for the browser). */
export type LivePerson = {
  tripId: string;
  name: string; // "Maya"
  score: number | null; // reliability (out of 100) next to the name; null = new rider
  image: string | null;
  people: number; // how many in their group
  distance: string; // "about 1 mile away" (rough on purpose)
  minutesLeft: number; // how much longer they'll wait
  asked: boolean; // I already asked to ride with them
};

/**
 * A ride already planned (a group, or a posted trip) that starts within your
 * distance and leaves while you're waiting. You can ask to join it.
 */
export type ScheduledRide = {
  key: string;
  href: string;
  when: string; // "9:40 PM" or "9:30 PM – 10:00 PM"
  riders: { name: string; score: number | null }[]; // each shown with their reliability score (null = new rider)
  status: string; // "Group · 2 seats open" / "Looking for riders"
  isGroup: boolean;
  distance: string; // where it starts, roughly
  join: { poolId: string } | { targetTripId: string };
  asked: boolean;
};

export type LiveState =
  | { ok: true; looking: false }
  | {
      ok: true;
      looking: true;
      myTripId: string; // for "Ride together" (asks to join their trip)
      expiresAt: number; // ms, for the countdown
      place: string; // where we think you are, e.g. "San Francisco International Airport"
      radiusMiles: number; // how far you said you'll go
      people: LivePerson[];
      scheduled: ScheduledRide[];
      /** Matched with someone: open the ride. */
      rideHref: string | null;
      /** Someone asked to ride with you: review it here. */
      requests: { count: number; href: string } | null;
    }
  | { ok: false; error: string };

const ACTIVE = ["OPEN", "POOLED"] as const;

/** Tap "Start looking" (or "Keep looking" to reset the timer). */
export async function startLooking(lat: number, lng: number, waitMinutes: number, partySize: number, radius: number): Promise<LiveState> {
  // Switched off for now (lib/features.ts): nobody can start sharing a location.
  if (!NEAR_ME_ENABLED) return { ok: false, error: "Near me is turned off for now." };
  const user = await requireProfile();
  const here = { lat, lng };
  if (!isValidLocation(here)) return { ok: false, error: "We couldn't read your location. Try again." };
  if (await isRateLimited(`live:${user.id}`, 20, 15 * 60_000)) {
    return { ok: false, error: "Too many tries. Wait a few minutes and try again." };
  }
  const campus = { lat: user.school.campusLat, lng: user.school.campusLng };
  if (isOnCampus(here, campus)) {
    return { ok: false, error: `You're at ${user.school.shortName}. Near me is for getting back to ${user.school.shortName}. To leave, post a trip.` };
  }

  const now = new Date();
  const wait = parseWait(waitMinutes);
  const until = new Date(now.getTime() + wait * 60_000);
  // Your short trip's window runs a little past your wait time, so a ride that
  // leaves just before your wait ends still overlaps enough to match
  // (matching needs MIN_OVERLAP_MINUTES in common).
  const leaveBy = new Date(until.getTime() + MIN_OVERLAP_MINUTES * 60_000);
  const people = Math.min(3, Math.max(1, Math.round(Number(partySize) || 1)));
  const spot = roundLocation(here);
  const radiusKm = parseRadiusKm(radius);

  // Name the place after where you are (an airport, a station...), if we know it.
  // Your real location never goes to any outside map service.
  const place = placeAt(spot, await listHotspots(user.schoolId));
  const where = place
    ? { hotspotId: place.id, placeName: place.name, placeLat: place.lat, placeLng: place.lng }
    : { hotspotId: null, placeName: "Off campus", placeLat: spot.lat, placeLng: spot.lng };

  const existing = await prisma.liveLook.findUnique({ where: { userId: user.id }, include: { trip: true } });
  if (existing && ACTIVE.includes(existing.trip.status as (typeof ACTIVE)[number])) {
    // Already looking: move the timer (and the place, if you haven't matched yet).
    const matched = existing.trip.status === "POOLED";
    await prisma.$transaction([
      prisma.liveLook.update({ where: { id: existing.id }, data: { ...spot, radiusKm, expiresAt: until } }),
      prisma.trip.update({
        where: { id: existing.tripId },
        data: { latestDeparture: leaveBy, ...(matched ? {} : { ...where, partySize: people }) },
      }),
    ]);
    return liveState(user, null);
  }
  if (existing) await prisma.liveLook.delete({ where: { id: existing.id } });

  // Same anti-spam limit as posting a trip.
  const active = await prisma.trip.count({ where: { userId: user.id, status: { in: [...ACTIVE] }, latestDeparture: { gte: now } } });
  if (active >= 10) return { ok: false, error: "You already have 10 upcoming trips. Cancel one first." };

  const look = await prisma.$transaction(async (tx) => {
    const trip = await tx.trip.create({
      data: {
        userId: user.id,
        schoolId: user.schoolId,
        direction: "TO_CAMPUS",
        ...where,
        earliestDeparture: now,
        latestDeparture: leaveBy,
        partySize: people,
        riderGender: user.gender, // private copy, used only for matching
        canUberSplit: user.payApps.includes("UBER"),
        payApps: user.payApps,
      },
    });
    return tx.liveLook.create({
      data: { userId: user.id, schoolId: user.schoolId, tripId: trip.id, ...spot, radiusKm, expiresAt: until },
      include: { trip: true },
    });
  });
  // Students already waiting near you don't have to keep the app open:
  // they get a notification that you just started looking.
  queueNotifications(() => tellOthersWaitingNearby(user, look));
  return liveState(user, null);
}

/**
 * "Maya is looking nearby": sent to everyone already waiting close enough to
 * ride with the student who just started (same distance and ride rules as the
 * list on the page). Each pair hears about each other once.
 */
async function tellOthersWaitingNearby(
  user: User,
  look: { id: string; lat: number; lng: number; radiusKm: number; trip: Parameters<typeof checkGroup>[0][number] },
) {
  const now = new Date();
  const blocked = await blockedUserIds(user.id);
  const others = await prisma.liveLook.findMany({
    where: {
      schoolId: user.schoolId,
      expiresAt: { gt: now },
      userId: { notIn: [user.id, ...blocked] },
      user: { status: { in: ["ACTIVE", "FLAGGED"] } },
      trip: { status: "OPEN" },
    },
    include: { trip: true },
    take: 200,
  });
  const name = user.firstName ?? "A student";
  return others
    .filter((o) => isClose(look, o, look.radiusKm, o.radiusKm) && checkGroup([look.trip, o.trip]).ok)
    .map((o) => ({
      userId: o.userId,
      type: "MATCH_FOUND" as const,
      title: `${name} is looking nearby`,
      body: `${name} is ${distanceLabel(haversineKm(look, o))}, heading back to ${user.school.shortName} too. Open Near me to ride together.`,
      url: "/nearby",
      dedupeKey: `nearby:${o.id}:${look.id}`,
    }));
}

/** Refresh (every few seconds while looking). Sends your newest location if we have it. */
export async function checkLooking(lat?: number, lng?: number): Promise<LiveState> {
  const user = await requireProfile();
  const here = lat !== undefined && lng !== undefined && isValidLocation({ lat, lng }) ? roundLocation({ lat, lng }) : null;
  return liveState(user, here);
}

/** Change how far you'll go to meet someone (keeps your timer). */
export async function setRadius(radius: number): Promise<LiveState> {
  const user = await requireProfile();
  await prisma.liveLook.updateMany({ where: { userId: user.id }, data: { radiusKm: parseRadiusKm(radius) } });
  return liveState(user, null);
}

/** Tap "Stop looking". Your location is deleted. */
export async function stopLooking(): Promise<LiveState> {
  const user = await requireProfile();
  const look = await prisma.liveLook.findUnique({ where: { userId: user.id }, include: { trip: true } });
  if (!look) return { ok: true, looking: false };

  const pool = await findPoolForTrip(look.tripId);
  const matched = pool ? approvedMembers(pool).length >= 2 : false;
  await prisma.$transaction(async (tx) => {
    await tx.liveLook.delete({ where: { id: look.id } });
    // Not riding with anyone yet: the short trip goes away too (no penalty).
    // Already matched: keep the ride, just stop showing your location.
    if (!matched && look.trip.status === "OPEN") {
      await tx.trip.update({ where: { id: look.tripId }, data: { status: "CANCELLED", cancelledAt: new Date() } });
      await removeTripFromPools(tx, look.tripId);
    }
  });
  return { ok: true, looking: false };
}

async function liveState(user: User, here: { lat: number; lng: number } | null): Promise<LiveState> {
  const now = new Date();
  // Privacy: locations are deleted as soon as the wait time is over.
  await prisma.liveLook.deleteMany({ where: { expiresAt: { lt: now } } });

  let mine = await prisma.liveLook.findUnique({ where: { userId: user.id }, include: { trip: true } });
  if (!mine || !ACTIVE.includes(mine.trip.status as (typeof ACTIVE)[number])) return { ok: true, looking: false };
  if (here) mine = await prisma.liveLook.update({ where: { id: mine.id }, data: here, include: { trip: true } });

  // My ride: matched, or someone asked to join me?
  const pool = await findPoolForTrip(mine.tripId);
  const matched = pool && approvedMembers(pool).length >= 2;
  const waiting = pool ? pool.members.filter((m) => m.status === "REQUESTED").length : 0;

  // Who I've asked already (their pool holds their trip).
  const myAsks = await prisma.poolMember.findMany({
    where: { tripId: mine.tripId, status: "REQUESTED" },
    select: { pool: { select: { members: { where: { status: "APPROVED" }, select: { tripId: true } } } } },
  });
  const asked = new Set(myAsks.flatMap((a) => a.pool.members.map((m) => m.tripId)).filter((id): id is string => Boolean(id)));

  // Everyone else looking near me right now, who could actually ride with me
  // (seats, luggage, a way to pay each other, women-only: same rules as always).
  const blocked = await blockedUserIds(user.id);
  const others = await prisma.liveLook.findMany({
    where: {
      schoolId: user.schoolId,
      expiresAt: { gt: now },
      userId: { notIn: [user.id, ...blocked] },
      user: { status: { in: ["ACTIVE", "FLAGGED"] } },
      trip: { status: "OPEN" },
    },
    include: { trip: true, user: { select: { firstName: true, image: true, reliabilityScore: true, completedRides: true } } },
    take: 200,
  });
  const people = others
    .filter((o) => isClose(mine, o, mine.radiusKm, o.radiusKm) && checkGroup([mine.trip, o.trip]).ok)
    .map((o) => ({ o, km: haversineKm(mine, o) }))
    .sort((a, b) => a.km - b.km)
    .slice(0, 20)
    .map(({ o, km }) => ({
      tripId: o.tripId,
      name: o.user.firstName ?? "A student",
      score: shownScore(o.user),
      image: o.user.image,
      people: o.trip.partySize,
      distance: distanceLabel(km),
      minutesLeft: minutesLeft(o.expiresAt, now),
      asked: asked.has(o.tripId),
    }));

  const scheduled = await scheduledNear(user, mine, asked, blocked, now);

  return {
    ok: true,
    looking: true,
    scheduled,
    myTripId: mine.tripId,
    expiresAt: mine.expiresAt.getTime(),
    place: mine.trip.placeName,
    radiusMiles: radiusMiles(mine.radiusKm),
    people,
    rideHref: matched ? `/pools/${pool!.id}` : null,
    requests: !matched && pool && waiting > 0 ? { count: waiting, href: `/pools/${pool.id}` } : null,
  };
}

/**
 * Rides already planned that you could join right now: groups and posted
 * trips heading back, starting within YOUR distance, leaving while you wait,
 * with room and a way to pay each other (same rules as matching everywhere).
 */
async function scheduledNear(
  user: User,
  mine: { lat: number; lng: number; radiusKm: number; expiresAt: Date; tripId: string; trip: Parameters<typeof canJoin>[1] & { id: string } },
  asked: Set<string>,
  blocked: string[],
  now: Date,
): Promise<ScheduledRide[]> {
  const tz = user.school.timezone;
  const startsNear = (lat: number, lng: number) => haversineKm(mine, { lat, lng }) <= mine.radiusKm;
  const out: (ScheduledRide & { km: number; at: number })[] = [];

  // Groups (2+ riders already).
  for (const pool of await openPools(user.schoolId, user.id)) {
    if (pool.direction !== "TO_CAMPUS" || !poolVisibleTo(user, pool)) continue;
    if (pool.members.some((m) => m.userId === user.id)) continue;
    if (!startsNear(pool.placeLat, pool.placeLng) || seatsLeft(approvedTrips(pool), pool.carSize) <= 0) continue;
    if (!canJoin(pool, mine.trip).ok) continue; // time (your wait), seats, luggage, paying
    const leaveAt = pool.pickupTime ?? pool.windowStart;
    if (leaveAt > mine.expiresAt) continue; // leaves after you stop waiting
    const riders = approvedMembers(pool).map((m) => ({ name: m.user.firstName ?? "A student", score: shownScore(m.user) }));
    const seats = seatsLeft(approvedTrips(pool), pool.carSize);
    const km = haversineKm(mine, { lat: pool.placeLat, lng: pool.placeLng });
    out.push({
      key: `pool:${pool.id}`,
      href: `/pools/${pool.id}`,
      when: formatTime(leaveAt, tz),
      riders,
      status: `Group · ${seats} seat${seats === 1 ? "" : "s"} open`,
      isGroup: true,
      distance: distanceLabel(km),
      join: { poolId: pool.id },
      asked: pool.members.some((m) => m.tripId === mine.tripId),
      km,
      at: leaveAt.getTime(),
    });
  }

  // Posted trips (not someone looking live: they're in the list above).
  const trips = await prisma.trip.findMany({
    where: {
      ...visibleTripsWhere(user, blocked, now),
      direction: "TO_CAMPUS",
      NOT: { userId: user.id },
      liveLook: null,
      earliestDeparture: { lte: mine.expiresAt }, // can leave before you stop waiting
    },
    include: { user: { select: { firstName: true, reliabilityScore: true, completedRides: true } } },
    take: 200,
  });
  for (const t of trips) {
    if (!startsNear(t.placeLat, t.placeLng) || !checkGroup([mine.trip, t]).ok) continue;
    const km = haversineKm(mine, { lat: t.placeLat, lng: t.placeLng });
    out.push({
      key: `trip:${t.id}`,
      href: `/trips/${t.id}`,
      when: formatWindow(t.earliestDeparture, t.latestDeparture, tz),
      riders: [{ name: t.user.firstName ?? "A student", score: shownScore(t.user) }],
      status: "Looking for riders",
      isGroup: false,
      distance: distanceLabel(km),
      join: { targetTripId: t.id },
      asked: asked.has(t.id),
      km,
      at: t.earliestDeparture.getTime(),
    });
  }

  // Soonest first.
  return out
    .sort((a, b) => a.at - b.at)
    .slice(0, 10)
    .map(({ km: _km, at: _at, ...ride }) => ride);
}
