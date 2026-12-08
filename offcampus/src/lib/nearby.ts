// "Students near you": rides that START near where you are right now and
// leave soon. Pure functions, tested in nearby.test.ts.
//
// Where a ride starts:
//   - leaving campus (FROM_CAMPUS): on campus,
//   - coming back (TO_CAMPUS): at the place, e.g. SFO.
// So at the airport you see students heading back to campus, and on campus
// you see students about to leave.
//
// Privacy: your location is only used for this one check. It's never saved,
// and nobody else ever sees it. Results are rides that are already on the
// ride board.
import { haversineKm, type LatLng } from "./geo";

/** How far the start can be: campus is big, other places are a few km. */
export const CAMPUS_RADIUS_KM = 4;
export const PLACE_RADIUS_KM = 3;
/** "Soon": rides whose window overlaps the next 6 hours (or started 30 min ago). */
export const NEARBY_HOURS = 6;
const GRACE_MS = 30 * 60_000;

export type NearbyRide = {
  direction: "FROM_CAMPUS" | "TO_CAMPUS";
  placeLat: number;
  placeLng: number;
  start: Date; // earliest departure (or the pool's window start)
  end: Date; // latest departure
};

/** Where this ride starts. */
export function startPoint(ride: NearbyRide, campus: LatLng): LatLng {
  return ride.direction === "FROM_CAMPUS" ? campus : { lat: ride.placeLat, lng: ride.placeLng };
}

/** Is this a plausible location (not 0,0 or out of range)? */
export function isValidLocation(p: { lat: unknown; lng: unknown }): p is LatLng {
  return (
    typeof p.lat === "number" && typeof p.lng === "number" &&
    Number.isFinite(p.lat) && Number.isFinite(p.lng) &&
    Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180 &&
    !(p.lat === 0 && p.lng === 0)
  );
}

/**
 * How far (km) this ride's start is from me, if it starts near me and leaves
 * soon. Null otherwise.
 */
export function nearbyKm(ride: NearbyRide, me: LatLng, campus: LatLng, now: Date): number | null {
  const soonEnd = now.getTime() + NEARBY_HOURS * 3600_000;
  const leavesSoon = ride.start.getTime() <= soonEnd && ride.end.getTime() >= now.getTime() - GRACE_MS;
  if (!leavesSoon) return null;
  const km = haversineKm(me, startPoint(ride, campus));
  const radius = ride.direction === "FROM_CAMPUS" ? CAMPUS_RADIUS_KM : PLACE_RADIUS_KM;
  return km <= radius ? km : null;
}

/** "0.3 mi away" / "2 mi away" (US students think in miles). */
export function distanceLabel(km: number): string {
  const miles = km * 0.621371;
  if (miles < 0.1) return "right here";
  return `${miles < 1 ? miles.toFixed(1) : Math.round(miles)} mi away`;
}
