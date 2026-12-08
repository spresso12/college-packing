"use server";

// "Students near you": the phone sends its location once, we answer with the
// rides that start near there and leave in the next few hours.
// The location is NOT saved anywhere and nobody else ever sees it.
import { prisma } from "@/lib/db";
import { requireProfile } from "@/lib/session";
import { blockedUserIds, routeLabel } from "@/lib/trips";
import { approvedMembers, approvedTrips } from "@/lib/pools";
import { openPools } from "@/lib/match-queries";
import { seatsLeft } from "@/lib/vehicle";
import { formatDayLabel, formatTime, formatWindow } from "@/lib/time";
import { distanceLabel, isValidLocation, nearbyKm, NEARBY_HOURS } from "@/lib/nearby";
import { poolVisibleTo, visibleTripsWhere } from "@/lib/visibility";
import { isRateLimited } from "@/lib/rate-limit";

/** One ride in the "Students near you" list (plain data for the browser). */
export type NearbyItem = {
  href: string;
  when: string; // "Today · 9:00 PM" or "Today · 9:00 PM – 9:30 PM"
  route: string; // "San Francisco International Airport → Campus"
  who: string; // "Maya · 2027" or "Maya and Jordan"
  status: string; // "Looking for riders" / "Group · 2 seats open"
  isGroup: boolean;
  distance: string; // "0.3 mi away" (from where the ride starts, not from a person)
  at: number; // when it leaves (ms), for sorting
};

export type NearbyResult = { ok: true; items: NearbyItem[]; hours: number } | { ok: false; error: string };

export async function findNearby(lat: number, lng: number): Promise<NearbyResult> {
  const user = await requireProfile();
  const me = { lat, lng };
  if (!isValidLocation(me)) return { ok: false, error: "We couldn't read your location. Try again." };
  // Plenty for normal use; stops anyone scanning many locations.
  if (await isRateLimited(`nearby:${user.id}`, 30, 15 * 60_000)) {
    return { ok: false, error: "Too many searches. Try again in a few minutes." };
  }

  const now = new Date();
  const tz = user.school.timezone;
  const campus = { lat: user.school.campusLat, lng: user.school.campusLng };
  const soon = new Date(now.getTime() + NEARBY_HOURS * 3600_000);
  const blocked = await blockedUserIds(user.id);

  const [trips, pools] = await Promise.all([
    prisma.trip.findMany({
      // Same rules as the ride board (lib/visibility.ts), leaving soon, not mine.
      where: { ...visibleTripsWhere(user, blocked, now), earliestDeparture: { lte: soon }, NOT: { userId: user.id } },
      include: { user: { select: { firstName: true, classYear: true } } },
      orderBy: { earliestDeparture: "asc" },
      take: 200,
    }),
    openPools(user.schoolId, user.id),
  ]);

  const items: NearbyItem[] = [];
  for (const t of trips) {
    const km = nearbyKm({ ...t, start: t.earliestDeparture, end: t.latestDeparture }, me, campus, now);
    if (km === null) continue;
    const { from, to } = routeLabel(t.direction, t.placeName);
    items.push({
      href: `/trips/${t.id}`,
      when: `${formatDayLabel(t.earliestDeparture, tz)} · ${formatWindow(t.earliestDeparture, t.latestDeparture, tz)}`,
      route: `${from} → ${to}`,
      who: [t.user.firstName, t.user.classYear].filter(Boolean).join(" · "),
      status: "Looking for riders",
      isGroup: false,
      distance: distanceLabel(km),
      at: t.earliestDeparture.getTime(),
    });
  }
  for (const p of pools) {
    if (!poolVisibleTo(user, p) || p.members.some((m) => m.userId === user.id)) continue;
    const seats = seatsLeft(approvedTrips(p), p.carSize);
    if (seats <= 0) continue;
    const km = nearbyKm({ ...p, start: p.windowStart, end: p.windowEnd }, me, campus, now);
    if (km === null) continue;
    const { from, to } = routeLabel(p.direction, p.placeName);
    const leaveAt = p.pickupTime ?? p.windowStart;
    const names = approvedMembers(p).map((m) => m.user.firstName ?? "A student");
    items.push({
      href: `/pools/${p.id}`,
      when: `${formatDayLabel(leaveAt, tz)} · ${formatTime(leaveAt, tz)}`,
      route: `${from} → ${to}`,
      who: names.length <= 2 ? names.join(" and ") : `${names.slice(0, 2).join(", ")} and ${names.length - 2} more`,
      status: `Group · ${seats} seat${seats === 1 ? "" : "s"} open`,
      isGroup: true,
      distance: distanceLabel(km),
      at: leaveAt.getTime(),
    });
  }

  // Soonest first: what matters most when you're standing at the airport.
  items.sort((a, b) => a.at - b.at);
  return { ok: true, items: items.slice(0, 10), hours: NEARBY_HOURS };
}
