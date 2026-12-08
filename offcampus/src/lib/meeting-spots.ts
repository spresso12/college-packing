// Database side of meeting spots: which spots fit a pool, and the app's
// automatic pick (see autoMeetingSpot in meetup.ts for the rules).
import type { Prisma, PrismaClient } from "@prisma/client";
import { haversineKm } from "./geo";
import { postSystemMessage } from "./chat";
import { AIRPORT_MEET_NOTE, autoMeetingSpot, meetingSpotMessage, NEARBY_SPOT_KM, spotNote } from "./meetup";

type Db = PrismaClient | Prisma.TransactionClient;

/** Active campus meeting spots (not the ones at destinations). */
export function campusMeetingSpots(db: Db, schoolId: string) {
  return db.campusSpot.findMany({
    where: { schoolId, isActive: true, hotspotId: null },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
}

/**
 * Meeting spots at a destination, for a ride back to campus: the hotspot's
 * own spots, or else any destination spot within 1 km (e.g. a custom place
 * downtown, or "Palo Alto Caltrain" borrowing the downtown Palo Alto spots).
 */
export async function placeMeetingSpots(db: Db, pool: { schoolId: string; hotspotId: string | null; placeLat: number; placeLng: number }) {
  const spots = await db.campusSpot.findMany({
    where: { schoolId: pool.schoolId, isActive: true, hotspotId: { not: null } },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  const own = pool.hotspotId ? spots.filter((s) => s.hotspotId === pool.hotspotId) : [];
  if (own.length) return own;
  const here = { lat: pool.placeLat, lng: pool.placeLng };
  return spots
    .map((s) => ({ spot: s, km: haversineKm({ lat: s.lat, lng: s.lng }, here) }))
    .filter((x) => x.km <= NEARBY_SPOT_KM)
    .sort((a, b) => a.km - b.km) // closest first
    .map((x, i) => ({ ...x.spot, sortOrder: i }));
}

/**
 * Sets the pool's meeting spot automatically, unless the organizer chose one
 * themselves (pickupAuto = false with a spot set) or the car is booked.
 * Re-runs whenever riders join or leave, so it follows the riders' picks.
 * Posts the new spot to the pool chat when it changes.
 */
export async function applyAutoMeetingSpot(db: Db, poolId: string) {
  const pool = await db.pool.findUniqueOrThrow({
    where: { id: poolId },
    include: {
      hotspot: { select: { name: true, terminals: true, lat: true, lng: true } },
      members: { where: { status: "APPROVED" }, include: { trip: { select: { campusSpotId: true, airportTerminal: true } } } },
    },
  });
  if (pool.status === "BOOKED" || (!pool.pickupAuto && pool.pickupSpot)) return;

  const campusSpots = pool.direction === "FROM_CAMPUS" ? await campusMeetingSpots(db, pool.schoolId) : [];
  const placeSpots = pool.direction === "TO_CAMPUS" ? await placeMeetingSpots(db, pool) : [];
  const pick = autoMeetingSpot({
    direction: pool.direction,
    campusSpots,
    placeSpots,
    terminals: pool.hotspot?.terminals ?? [],
    riderSpotIds: pool.members.map((m) => m.trip?.campusSpotId ?? null),
    riderTerminals: pool.members.map((m) => m.trip?.airportTerminal ?? null),
  });
  if (!pick) return;

  let next: { pickupSpot: string; pickupNote: string | null; pickupLat: number | null; pickupLng: number | null };
  if (pick.kind === "spot") {
    const spot = [...campusSpots, ...placeSpots].find((s) => s.id === pick.spotId)!;
    next = { pickupSpot: spot.name, pickupNote: spotNote(spot), pickupLat: spot.lat, pickupLng: spot.lng };
  } else {
    next = {
      pickupSpot: `${pool.hotspot!.name}, ${pick.terminal} arrivals`,
      pickupNote: AIRPORT_MEET_NOTE,
      pickupLat: pool.hotspot!.lat,
      pickupLng: pool.hotspot!.lng,
    };
  }
  if (next.pickupSpot === pool.pickupSpot) return; // nothing changed

  await db.pool.update({ where: { id: poolId }, data: { ...next, pickupAuto: true } });
  await postSystemMessage(db, poolId, pool.creatorId, meetingSpotMessage(next.pickupSpot, next.pickupNote, null, null));
}
