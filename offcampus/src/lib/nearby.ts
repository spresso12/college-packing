// "Near me": live, for getting back to campus.
//
// A student who is out (just landed at the airport, done in the city) taps
// "Start looking" and picks how long they'll wait (15–60 minutes). While
// they're looking, they can see other students who are ALSO looking right
// now, close by, and heading back too. Then they ask to ride together.
//
// Privacy, on purpose:
//   - You only see others while you're looking yourself (it's two-way).
//   - Others see your first name and ROUGHLY how far away you are ("about
//     1 mile away"), never your exact spot. We store it rounded (~100 m).
//   - It turns off when you stop or when your wait time runs out, and the
//     location is deleted then.
// Pure functions here, tested in nearby.test.ts.
import { haversineKm, type LatLng } from "./geo";

/** On campus (closer than this to the campus center) you don't need a ride back. */
export const CAMPUS_RADIUS_KM = 4;
/** How far you'll go to meet someone: you pick one (in miles). */
export const RADIUS_CHOICES_MILES = [0.5, 1, 2, 5] as const;
export const DEFAULT_RADIUS_MILES = 2;
const KM_PER_MILE = 1.609344;
/** A place (like an airport) counts as "where you are" within this distance. */
export const PLACE_RADIUS_KM = 3;
/** How long you can choose to wait, in minutes. */
export const WAIT_CHOICES = [15, 30, 45, 60] as const;
export const DEFAULT_WAIT = 30;

/** Is this a plausible location (not 0,0 or out of range)? */
export function isValidLocation(p: { lat: unknown; lng: unknown }): p is LatLng {
  return (
    typeof p.lat === "number" && typeof p.lng === "number" &&
    Number.isFinite(p.lat) && Number.isFinite(p.lng) &&
    Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180 &&
    !(p.lat === 0 && p.lng === 0)
  );
}

/** One of the wait choices; anything else becomes the default. */
export function parseWait(minutes: unknown): number {
  const n = Number(minutes);
  return (WAIT_CHOICES as readonly number[]).includes(n) ? n : DEFAULT_WAIT;
}

/** One of the radius choices, in km; anything else becomes the default. */
export function parseRadiusKm(miles: unknown): number {
  const n = Number(miles);
  const pick = (RADIUS_CHOICES_MILES as readonly number[]).includes(n) ? n : DEFAULT_RADIUS_MILES;
  return pick * KM_PER_MILE;
}

/** Back from km to the miles choice ("2"), for showing it. */
export function radiusMiles(km: number): number {
  return Math.round((km / KM_PER_MILE) * 2) / 2;
}

/** Rounded to 3 decimals (about 100 m), so we never keep an exact spot. */
export function roundLocation(p: LatLng): LatLng {
  return { lat: Math.round(p.lat * 1000) / 1000, lng: Math.round(p.lng * 1000) / 1000 };
}

export function isOnCampus(me: LatLng, campus: LatLng): boolean {
  return haversineKm(me, campus) <= CAMPUS_RADIUS_KM;
}

/** The closest known place (airport, station...) if you're at it, else null. */
export function placeAt<T extends { lat: number; lng: number }>(me: LatLng, places: T[]): T | null {
  let best: T | null = null;
  let bestKm = PLACE_RADIUS_KM;
  for (const p of places) {
    const km = haversineKm(me, p);
    if (km <= bestKm) {
      best = p;
      bestKm = km;
    }
  }
  return best;
}

/**
 * Close enough to ride together? Both of you have to be OK with the distance:
 * it must fit inside the smaller of the two radiuses you picked.
 */
export function isClose(me: LatLng, them: LatLng, myRadiusKm: number, theirRadiusKm: number): boolean {
  return haversineKm(me, them) <= Math.min(myRadiusKm, theirRadiusKm);
}

/**
 * Roughly how far, on purpose not exact (so nobody can pinpoint anyone):
 * "very close", "about half a mile away", "about 1 mile away", "about 2 miles away".
 */
export function distanceLabel(km: number): string {
  const miles = km * 0.621371;
  if (miles < 0.25) return "very close";
  if (miles < 0.75) return "about half a mile away";
  if (miles < 1.5) return "about 1 mile away";
  return `about ${Math.round(miles)} miles away`;
}

/** "28 min left" (never below 1 while it's still on). */
export function minutesLeft(expiresAt: Date, now: Date): number {
  return Math.max(1, Math.ceil((expiresAt.getTime() - now.getTime()) / 60_000));
}
