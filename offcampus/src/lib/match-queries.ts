// Database queries that feed the matching rules in matching.ts.
// Pattern: load a few likely candidates with a cheap query, then let the tested
// `checkGroup` / `findMatches` functions make the real decision.
import type { Trip } from "@prisma/client";
import { prisma } from "@/lib/db";
import { checkGroup, findMatches, type Match, type MatchFailure } from "@/lib/matching";
import { blockedUserIds, tripCardInclude, type TripWithPeople } from "@/lib/trips";
import type { CarSize } from "@/lib/vehicle";
import { approvedMembers, approvedTrips, canJoin, JOIN_CLOSES_MINUTES, poolInclude, type PoolWithMembers } from "@/lib/pools";
import { localDateString, localTimeString } from "@/lib/time";

/** My upcoming trips that are still looking for a ride. */
export async function myOpenTrips(userId: string) {
  return prisma.trip.findMany({
    where: { userId, status: "OPEN", listed: true, latestDeparture: { gte: new Date() } },
    orderBy: { earliestDeparture: "asc" },
  });
}

/** Which of my open trips could join a group made of `groupTrips` (riding in a car of `size`)? */
export function compatibleTrips<T extends Trip>(mine: T[], groupTrips: Trip[], size: CarSize = "STANDARD"): T[] {
  return mine.filter((t) => checkGroup([...groupTrips, t], size).ok);
}

/** Rides leaving before this don't take new people (see JOIN_CLOSES_MINUTES). */
function soon(): Date {
  return new Date(Date.now() + JOIN_CLOSES_MINUTES * 60_000);
}

/** Live pools with at least 2 approved riders that are still taking people. */
export async function openPools(schoolId: string, viewerId: string) {
  const blocked = await blockedUserIds(viewerId);
  const pools = await prisma.pool.findMany({
    // Still taking people: hasn't left yet (see joinClosesAt).
    where: {
      schoolId,
      status: "OPEN",
      OR: [
        { pickupTime: { gt: soon() } },
        { pickupTime: null, windowEnd: { gt: soon() } },
      ],
    },
    include: poolInclude,
    orderBy: { windowStart: "asc" },
    take: 50,
  });
  return pools.filter((p) => {
    const approved = approvedMembers(p);
    return approved.length >= 2 && !approved.some((m) => blocked.includes(m.userId));
  });
}

export type TripMatches = {
  trips: Match<TripWithPeople>[];
  pools: { pool: PoolWithMembers; window: { start: Date; end: Date } }[];
  /** Going to the same place at the same time, but can't take you, and why. */
  nearMisses: NearMiss[];
};

export type NearMiss =
  | { kind: "pool"; pool: PoolWithMembers; reason: MatchFailure }
  | { kind: "trip"; trip: TripWithPeople; reason: MatchFailure };

// Reasons worth telling the student about: the rides line up (same place,
// same time) and something fixable or practical is in the way. We never say a
// ride is women-only to someone it's hidden from.
const NEAR_MISS_REASONS: MatchFailure[] = ["too_many_people", "too_much_luggage", "no_way_to_pay", "app_split_required"];

/** Suggested rides for one of my trips: other open trips and open pools. */
export async function findMatchesForTrip(trip: Trip, viewerId: string): Promise<TripMatches> {
  const blocked = await blockedUserIds(viewerId);

  // Cheap first pass in the database: same school + direction, windows overlap.
  const candidates = await prisma.trip.findMany({
    where: {
      schoolId: trip.schoolId,
      direction: trip.direction,
      status: "OPEN",
      listed: true,
      userId: { notIn: [viewerId, ...blocked] },
      user: { status: { in: ["ACTIVE", "FLAGGED"] } },
      earliestDeparture: { lt: trip.latestDeparture },
      latestDeparture: { gt: trip.earliestDeparture, gte: soon() }, // hasn't left yet
    },
    include: tripCardInclude,
    take: 100,
  });

  const nearMisses: NearMiss[] = [];
  const pools = (await openPools(trip.schoolId, viewerId))
    .filter((p) => p.direction === trip.direction && !p.members.some((m) => m.userId === viewerId))
    .flatMap((pool) => {
      const result = canJoin(pool, trip);
      if (result.ok) return [{ pool, window: result.window }];
      if (NEAR_MISS_REASONS.includes(result.reason as MatchFailure) && !pool.sameGenderOnly) {
        nearMisses.push({ kind: "pool", pool, reason: result.reason as MatchFailure });
      }
      return [];
    });

  for (const c of candidates) {
    const result = checkGroup([trip, c]);
    if (!result.ok && NEAR_MISS_REASONS.includes(result.reason) && !c.sameGenderOnly) {
      nearMisses.push({ kind: "trip", trip: c, reason: result.reason });
    }
  }

  return { trips: findMatches(trip, candidates), pools, nearMisses };
}

/** Link to the "Post a trip" form, prefilled to match another trip or pool. */
export function matchingTripLink(
  target: { direction: string; earliest: Date; latest: Date; hotspotSlug?: string | null },
  timeZone: string,
): string {
  const params = new URLSearchParams({
    dir: target.direction,
    date: localDateString(target.earliest, timeZone),
    earliest: localTimeString(target.earliest, timeZone),
    latest: localTimeString(target.latest, timeZone),
  });
  if (target.hotspotSlug) params.set("to", target.hotspotSlug);
  return `/trips/new?${params}`;
}

export { approvedTrips };
