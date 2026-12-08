// Shared helpers for loading and displaying trips.
import type { Prisma, TripDirection } from "@prisma/client";
import { prisma } from "@/lib/db";
import { localHour } from "@/lib/time";

/**
 * What to load alongside each trip for the ride board. Only public profile
 * fields: never email, phone, gender, or emergency contact.
 */
export const tripCardInclude = {
  user: { select: { id: true, firstName: true, image: true, classYear: true, reliabilityScore: true } },
  hotspot: { select: { category: true, servedByShuttle: true, slug: true } },
} satisfies Prisma.TripInclude;

export type TripWithPeople = Prisma.TripGetPayload<{ include: typeof tripCardInclude }>;

/** Everyone this user has blocked or been blocked by. They never see each other. */
export async function blockedUserIds(userId: string): Promise<string[]> {
  const blocks = await prisma.block.findMany({
    where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
    select: { blockerId: true, blockedId: true },
  });
  return blocks.map((b) => (b.blockerId === userId ? b.blockedId : b.blockerId));
}

/**
 * { from: "Stanford", to: "San Francisco International Airport" } or the
 * reverse, depending on direction. `home` is the school's short name.
 */
export function routeLabel(direction: TripDirection, placeName: string, home: string) {
  return direction === "FROM_CAMPUS" ? { from: home, to: placeName } : { from: placeName, to: home };
}

export function isAirportTrip(trip: { hotspot: { category: string } | null }): boolean {
  return trip.hotspot?.category === "AIRPORT";
}

/** Trips that might leave between 10pm and 6am. Used for the "late night" badge and safe-ride check-ins. */
export function isLateNight(trip: { earliestDeparture: Date; latestDeparture: Date }, timeZone: string): boolean {
  const late = (h: number) => h >= 22 || h < 6;
  return late(localHour(trip.earliestDeparture, timeZone)) || late(localHour(trip.latestDeparture, timeZone));
}

/** In break/finals mode, airport trips go first; otherwise just by time. */
export function sortForBoard<T extends { earliestDeparture: Date; hotspot: { category: string } | null }>(
  trips: T[],
  breakMode: boolean,
): T[] {
  return [...trips].sort((a, b) => {
    if (breakMode) {
      const airportFirst = Number(isAirportTrip(b)) - Number(isAirportTrip(a));
      if (airportFirst !== 0) return airportFirst;
    }
    return a.earliestDeparture.getTime() - b.earliestDeparture.getTime();
  });
}

export function formatDollars(cents: number): string {
  return `$${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;
}
