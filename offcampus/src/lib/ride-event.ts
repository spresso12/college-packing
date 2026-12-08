// Turns a pool into a calendar event (used by "Add to calendar").
import { MEET_THEN_CALL } from "@/lib/meetup";
import type { PoolWithMembers } from "@/lib/pools";
import { approvedMembers } from "@/lib/pools";
import { routeLabel } from "@/lib/trips";
import { absoluteUrl } from "@/lib/site";
import type { RideEvent } from "@/lib/calendar";
import { haversineKm } from "@/lib/geo";
import { estimateDriveMinutes } from "@/lib/travel-time";

/**
 * The event runs from the leave time until the estimated arrival: the drive
 * time for that distance at that hour and day (see lib/travel-time.ts).
 */
export function rideEventFor(pool: PoolWithMembers, school: { campusLat: number; campusLng: number; timezone: string; shortName: string }): RideEvent {
  const start = pool.pickupTime ?? pool.windowStart;
  const km = haversineKm({ lat: school.campusLat, lng: school.campusLng }, { lat: pool.placeLat, lng: pool.placeLng });
  const driveMinutes = estimateDriveMinutes(km, start, school.timezone);
  const { to } = routeLabel(pool.direction, pool.placeName, school.shortName);
  const riders = approvedMembers(pool).map((m) => m.user.firstName ?? "A rider");
  const spot = pool.pickupSpot ? [pool.pickupSpot, pool.pickupNote].filter(Boolean).join(". ") : "Meeting spot: see the pool page";
  return {
    id: pool.id,
    title: `Ride to ${to} (OffCampus)`,
    start,
    end: new Date(start.getTime() + driveMinutes * 60_000),
    location: spot,
    details: [
      `Riding with: ${riders.join(", ")}.`,
      `About ${driveMinutes} minutes at that time of day (estimate, not live traffic).`,
      MEET_THEN_CALL,
      `Pool page (times can change): ${absoluteUrl(`/pools/${pool.id}`)}`,
    ].join("\n"),
  };
}
