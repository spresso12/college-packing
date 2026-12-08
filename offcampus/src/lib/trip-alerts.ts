// Who to tell when a new trip is posted:
//   • owners of open trips it matches ("New match for your ride to SFO"), and
//   • students with a ride alert for that place and day ("Someone's going to SFO on Fri").
import type { Trip } from "@prisma/client";
import { prisma } from "@/lib/db";
import { findMatches, DESTINATION_RADIUS_KM } from "@/lib/matching";
import { blockedUserIds } from "@/lib/trips";
import { haversineKm } from "@/lib/geo";
import { formatDayLabel, formatWindow, localDateString, zonedToUtc } from "@/lib/time";
import type { NewNotification } from "@/lib/notify";

// Don't email more than this many students about one new trip.
const MAX_MATCH_ALERTS = 20;

/** The notifications to send for a newly posted trip. Also marks ride alerts as used. */
export async function alertsForNewTrip(
  trip: Trip,
  poster: { id: string; firstName: string | null },
  timeZone: string,
): Promise<NewNotification[]> {
  const blocked = await blockedUserIds(poster.id);
  const notInvolved = [poster.id, ...blocked];
  const name = poster.firstName ?? "A student";
  const out: NewNotification[] = [];

  // ── 1. Open trips this one matches ──
  const candidates = await prisma.trip.findMany({
    where: {
      schoolId: trip.schoolId,
      direction: trip.direction,
      status: "OPEN",
      listed: true,
      userId: { notIn: notInvolved },
      user: { status: { in: ["ACTIVE", "FLAGGED"] } },
      earliestDeparture: { lt: trip.latestDeparture },
      latestDeparture: { gt: trip.earliestDeparture, gte: new Date() },
    },
    take: 100,
  });
  for (const match of findMatches(trip, candidates).slice(0, MAX_MATCH_ALERTS)) {
    out.push({
      userId: match.trip.userId,
      type: "MATCH_FOUND",
      title: `New match for your ride to ${match.trip.placeName}`,
      body: `${name} is going too, ${formatDayLabel(match.window.start, timeZone)} ${formatWindow(match.window.start, match.window.end, timeZone)}. Open your trip to ride together.`,
      url: `/trips/${match.trip.id}`,
      dedupeKey: `match:${match.trip.id}:${trip.id}`,
    });
  }
  const alreadyTold = new Set(out.map((n) => n.userId));

  // ── 2. Ride alerts ("tell me when someone goes to SFO on Dec 12") ──
  const day = zonedToUtc(localDateString(trip.earliestDeparture, timeZone), "00:00", timeZone);
  const waiting = await prisma.waitlistRequest.findMany({
    where: {
      schoolId: trip.schoolId,
      direction: trip.direction,
      date: day,
      isActive: true,
      notifiedAt: null,
      userId: { notIn: notInvolved },
    },
    include: { user: { select: { gender: true, payApps: true } } },
    take: 200,
  });
  const fits = waiting.filter((w) => {
    const samePlace = trip.hotspotId
      ? w.hotspotId === trip.hotspotId
      : haversineKm({ lat: w.placeLat, lng: w.placeLng }, { lat: trip.placeLat, lng: trip.placeLng }) <= DESTINATION_RADIUS_KM;
    // A same-gender trip only alerts students it could actually match with.
    const genderOk = !trip.sameGenderOnly || (w.user.gender !== null && w.user.gender === trip.riderGender);
    // An "Uber Split Fare only" trip only alerts students who'll split in Uber.
    const payOk = !trip.appSplitOnly || w.user.payApps.includes("UBER");
    return samePlace && genderOk && payOk;
  });
  for (const w of fits) {
    if (!alreadyTold.has(w.userId)) {
      out.push({
        userId: w.userId,
        type: "WAITLIST_MATCH",
        title: `Someone's going to ${trip.placeName} ${formatDayLabel(trip.earliestDeparture, timeZone)}`,
        body: `${name} posted a ride, ${formatWindow(trip.earliestDeparture, trip.latestDeparture, timeZone)}. Post your trip to ride together.`,
        url: `/trips/${trip.id}`,
        dedupeKey: `waitlist:${w.id}`,
      });
      alreadyTold.add(w.userId);
    }
  }
  // Each ride alert fires once. (The student can make a new one.)
  if (fits.length) {
    await prisma.waitlistRequest.updateMany({ where: { id: { in: fits.map((w) => w.id) } }, data: { notifiedAt: new Date() } });
  }
  return out;
}
