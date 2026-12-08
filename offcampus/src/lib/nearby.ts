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
/** How far you'll go to meet someone, in miles (a slider). */
export const RADIUS_MILES = { min: 0.25, max: 5, step: 0.25, default: 2 } as const;
const KM_PER_MILE = 1.609344;
/** A place (like an airport) counts as "where you are" within this distance. */
export const PLACE_RADIUS_KM = 3;
/** How long you'll wait, in minutes (a slider). */
export const WAIT_MINUTES = { min: 10, max: 90, step: 5, default: 30 } as const;

/** Keep a slider value inside its range, on a step. Not a number: the default. */
function onSlider(value: unknown, r: { min: number; max: number; step: number; default: number }): number {
  const n = Number(value);
  if (value === null || value === "" || !Number.isFinite(n)) return r.default;
  const stepped = Math.round(n / r.step) * r.step;
  return Math.min(r.max, Math.max(r.min, Number(stepped.toFixed(2))));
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

/** Minutes you'll wait (10–90, in steps of 5). */
export function parseWait(minutes: unknown): number {
  return onSlider(minutes, WAIT_MINUTES);
}

/** How far you'll go (¼–5 miles, in steps of ¼), in km. */
export function parseRadiusKm(miles: unknown): number {
  return onSlider(miles, RADIUS_MILES) * KM_PER_MILE;
}

/** Back from km to miles (on a ¼ step), for showing it. */
export function radiusMiles(km: number): number {
  return onSlider(km / KM_PER_MILE, RADIUS_MILES);
}

/** "¼ mi", "½ mi", "1¾ mi", "5 mi". */
export function milesText(miles: number): string {
  const whole = Math.floor(miles);
  const part = { 0: "", 0.25: "¼", 0.5: "½", 0.75: "¾" }[Number((miles - whole).toFixed(2))] ?? "";
  return `${whole > 0 ? whole : ""}${part || (whole === 0 ? "0" : "")} mi`;
}

/** "30 min", "1 hour", "1 hr 15 min". */
export function waitText(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} hour${h === 1 ? "" : "s"}` : `${h} hr ${m} min`;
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

/** A countdown clock: "29:41", or "1:05:09" for over an hour. Never below 0:00. */
export function countdown(msLeft: number): string {
  const total = Math.max(0, Math.floor(msLeft / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = String(total % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

/** "28 min left" (never below 1 while it's still on). */
export function minutesLeft(expiresAt: Date, now: Date): number {
  return Math.max(1, Math.ceil((expiresAt.getTime() - now.getTime()) / 60_000));
}
