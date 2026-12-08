"use server";

// "Near me" (live): start looking for a ride back to campus, see who else is
// looking close by right now, stop looking. Rules and privacy: lib/nearby.ts.
//
// Starting to look makes a short trip for you ("leaving in the next N
// minutes" from where you are, back to campus). Asking someone to ride
// together then uses the normal request / pool / chat / fare split.
import { prisma } from "@/lib/db";
import { requireProfile } from "@/lib/session";
import { blockedUserIds } from "@/lib/trips";
import { approvedMembers, findPoolForTrip, removeTripFromPools } from "@/lib/pools";
import { checkGroup } from "@/lib/matching";
import { listHotspots } from "@/lib/hotspots";
import { haversineKm } from "@/lib/geo";
import { isRateLimited } from "@/lib/rate-limit";
import {
  distanceLabel,
  isClose,
  isOnCampus,
  isValidLocation,
  minutesLeft,
  parseWait,
  placeAt,
  roundLocation,
} from "@/lib/nearby";

type User = Awaited<ReturnType<typeof requireProfile>>;

/** Another student looking right now (plain data for the browser). */
export type LivePerson = {
  tripId: string;
  name: string; // "Maya · 2027"
  image: string | null;
  people: number; // how many in their group
  distance: string; // "about 1 mile away" (rough on purpose)
  minutesLeft: number; // how much longer they'll wait
  asked: boolean; // I already asked to ride with them
};

export type LiveState =
  | { ok: true; looking: false }
  | {
      ok: true;
      looking: true;
      myTripId: string; // for "Ride together" (asks to join their trip)
      expiresAt: number; // ms, for the countdown
      place: string; // where we think you are, e.g. "San Francisco International Airport"
      people: LivePerson[];
      /** Matched with someone: open the ride. */
      rideHref: string | null;
      /** Someone asked to ride with you: review it here. */
      requests: { count: number; href: string } | null;
    }
  | { ok: false; error: string };

const ACTIVE = ["OPEN", "POOLED"] as const;

/** Tap "Start looking" (or "Keep looking" to reset the timer). */
export async function startLooking(lat: number, lng: number, waitMinutes: number, partySize: number): Promise<LiveState> {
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
  const people = Math.min(4, Math.max(1, Math.round(Number(partySize) || 1)));
  const spot = roundLocation(here);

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
      prisma.liveLook.update({ where: { id: existing.id }, data: { ...spot, expiresAt: until } }),
      prisma.trip.update({
        where: { id: existing.tripId },
        data: { latestDeparture: until, ...(matched ? {} : { ...where, partySize: people }) },
      }),
    ]);
    return liveState(user, null);
  }
  if (existing) await prisma.liveLook.delete({ where: { id: existing.id } });

  // Same anti-spam limit as posting a trip.
  const active = await prisma.trip.count({ where: { userId: user.id, status: { in: [...ACTIVE] }, latestDeparture: { gte: now } } });
  if (active >= 10) return { ok: false, error: "You already have 10 upcoming trips. Cancel one first." };

  await prisma.$transaction(async (tx) => {
    const trip = await tx.trip.create({
      data: {
        userId: user.id,
        schoolId: user.schoolId,
        direction: "TO_CAMPUS",
        ...where,
        earliestDeparture: now,
        latestDeparture: until,
        partySize: people,
        riderGender: user.gender, // private copy, used only for matching
        canUberSplit: user.payApps.includes("UBER"),
        payApps: user.payApps,
      },
    });
    await tx.liveLook.create({ data: { userId: user.id, schoolId: user.schoolId, tripId: trip.id, ...spot, expiresAt: until } });
  });
  return liveState(user, null);
}

/** Refresh (every few seconds while looking). Sends your newest location if we have it. */
export async function checkLooking(lat?: number, lng?: number): Promise<LiveState> {
  const user = await requireProfile();
  const here = lat !== undefined && lng !== undefined && isValidLocation({ lat, lng }) ? roundLocation({ lat, lng }) : null;
  return liveState(user, here);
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
  const asked = new Set(myAsks.flatMap((a) => a.pool.members.map((m) => m.tripId)));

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
    include: { trip: true, user: { select: { firstName: true, classYear: true, image: true } } },
    take: 200,
  });
  const people = others
    .filter((o) => isClose(mine, o) && checkGroup([mine.trip, o.trip]).ok)
    .map((o) => ({ o, km: haversineKm(mine, o) }))
    .sort((a, b) => a.km - b.km)
    .slice(0, 20)
    .map(({ o, km }) => ({
      tripId: o.tripId,
      name: [o.user.firstName ?? "A student", o.user.classYear].filter(Boolean).join(" · "),
      image: o.user.image,
      people: o.trip.partySize,
      distance: distanceLabel(km),
      minutesLeft: minutesLeft(o.expiresAt, now),
      asked: asked.has(o.tripId),
    }));

  return {
    ok: true,
    looking: true,
    myTripId: mine.tripId,
    expiresAt: mine.expiresAt.getTime(),
    place: mine.trip.placeName,
    people,
    rideHref: matched ? `/pools/${pool!.id}` : null,
    requests: !matched && pool && waiting > 0 ? { count: waiting, href: `/pools/${pool.id}` } : null,
  };
}
