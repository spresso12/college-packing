// Database queries that feed the matching rules in matching.ts.
// Pattern: load a few likely candidates with a cheap query, then let the tested
// `checkGroup` / `findMatches` functions make the real decision.
import type { Trip } from "@prisma/client";
import { prisma } from "@/lib/db";
import { checkGroup, findMatches, type Match } from "@/lib/matching";
import { blockedUserIds, tripCardInclude, type TripWithPeople } from "@/lib/trips";
import type { CarSize } from "@/lib/vehicle";
import { approvedMembers, approvedTrips, canJoin, poolInclude, type PoolWithMembers } from "@/lib/pools";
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

/** Live pools with at least 2 approved riders that are still taking people. */
export async function openPools(schoolId: string, viewerId: string) {
  const blocked = await blockedUserIds(viewerId);
  const pools = await prisma.pool.findMany({
    where: { schoolId, status: "OPEN", windowEnd: { gte: new Date() } },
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
};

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
      latestDeparture: { gt: trip.earliestDeparture, gte: new Date() },
    },
    include: tripCardInclude,
    take: 100,
  });

  const pools = (await openPools(trip.schoolId, viewerId))
    .filter((p) => p.direction === trip.direction && !p.members.some((m) => m.userId === viewerId))
    .flatMap((pool) => {
      const result = canJoin(pool, trip);
      return result.ok ? [{ pool, window: result.window }] : [];
    });

  return { trips: findMatches(trip, candidates), pools };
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
