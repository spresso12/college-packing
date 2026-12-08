// Matching: which trips can share one car?
//
// Trips are compatible when ALL of these are true:
//   1. Different students, same school.
//   2. Same direction (both leaving campus, or both coming back).
//   3. Same destination: the same hotspot, or within DESTINATION_RADIUS_KM
//      (a few blocks, so nobody ends up dropped off across town).
//   4. Their departure windows overlap by at least MIN_OVERLAP_MINUTES.
//   5. Everyone (people + luggage) fits in one car (see vehicle.ts).
//   6. If anyone asked for a women-only ride, everyone is a woman.
//   7. If anyone asked to split only in the Uber app, everyone will accept
//      Uber Split Fare (so nobody has to be trusted to pay back by Venmo).
//
// These are pure functions (no database), so they're fully covered by tests.
// Imports are relative (not "@/...") so the seed script can use this file too.

import { haversineKm } from "./geo";
import { fitsInOneCar, type CarSize, type RiderGroup } from "./vehicle";
import { canSplitFare } from "./pay-paths";

// 0.5 km is about a 6 minute walk. It used to be 1.5 km, but that let two
// students going to opposite ends of downtown match, which wastes everyone's time.
export const DESTINATION_RADIUS_KM = 0.5;
export const MIN_OVERLAP_MINUTES = 15;

export type MatchableTrip = RiderGroup & {
  id: string;
  userId: string;
  schoolId: string;
  direction: "FROM_CAMPUS" | "TO_CAMPUS";
  hotspotId: string | null;
  placeLat: number;
  placeLng: number;
  earliestDeparture: Date;
  latestDeparture: Date;
  // Women-only rides (optional; gender is private, never shown).
  sameGenderOnly?: boolean;
  riderGender?: "WOMAN" | "MAN" | "NONBINARY" | null;
  // Paying: will this rider accept Uber Split Fare? Does this rider insist everyone does?
  canUberSplit?: boolean;
  appSplitOnly?: boolean;
  // The rider's payment apps: used to check everyone can pay the booker.
  payApps?: readonly string[];
  // "We want an UberXL" (6 seats). One trip asking is enough to make the group an XL.
  wantsXl?: boolean;
  // Airports: the terminal. Coming back, riders meet at their terminal, so it must match.
  airportTerminal?: string | null;
};

export type TimeWindow = { start: Date; end: Date };

/** The car a group rides in: an XL if the pool is one, or if any rider asked for one. */
export function groupCarSize(trips: Pick<MatchableTrip, "wantsXl">[], size: CarSize = "STANDARD"): CarSize {
  return size === "XL" || trips.some((t) => t.wantsXl) ? "XL" : "STANDARD";
}

export function windowOf(trip: Pick<MatchableTrip, "earliestDeparture" | "latestDeparture">): TimeWindow {
  return { start: trip.earliestDeparture, end: trip.latestDeparture };
}

export function minutesIn(window: TimeWindow): number {
  return (window.end.getTime() - window.start.getTime()) / 60_000;
}

/**
 * The time span that's inside every window, or null if they don't share
 * at least MIN_OVERLAP_MINUTES.
 *   [6:00–7:30] and [6:30–8:00]  ->  [6:30–7:30]
 */
export function intersectWindows(windows: TimeWindow[]): TimeWindow | null {
  if (windows.length === 0) return null;
  const start = new Date(Math.max(...windows.map((w) => w.start.getTime())));
  const end = new Date(Math.min(...windows.map((w) => w.end.getTime())));
  const overlap = { start, end };
  return minutesIn(overlap) >= MIN_OVERLAP_MINUTES ? overlap : null;
}

/** Same hotspot, or two points close enough to share a drop-off. */
export function sameDestination(
  a: Pick<MatchableTrip, "hotspotId" | "placeLat" | "placeLng">,
  b: Pick<MatchableTrip, "hotspotId" | "placeLat" | "placeLng">,
): boolean {
  if (a.hotspotId && a.hotspotId === b.hotspotId) return true;
  return haversineKm({ lat: a.placeLat, lng: a.placeLng }, { lat: b.placeLat, lng: b.placeLng }) <= DESTINATION_RADIUS_KM;
}

export type MatchFailure =
  | "same_person"
  | "different_school"
  | "different_direction"
  | "different_destination"
  | "different_terminal"
  | "no_time_overlap"
  | "too_many_people"
  | "too_much_luggage"
  | "gender_mismatch"
  | "app_split_required"
  | "no_way_to_pay";

export type GroupCheck = { ok: true; window: TimeWindow } | { ok: false; reason: MatchFailure };

/**
 * Can all of these trips ride together in one car? Works for 2 trips or a whole pool.
 * `size`: the pool's car (new matches between two trips assume a regular car).
 */
export function checkGroup(trips: MatchableTrip[], size: CarSize = "STANDARD"): GroupCheck {
  if (new Set(trips.map((t) => t.userId)).size !== trips.length) return { ok: false, reason: "same_person" };

  const [first] = trips;
  if (trips.some((t) => t.schoolId !== first.schoolId)) return { ok: false, reason: "different_school" };
  if (trips.some((t) => t.direction !== first.direction)) return { ok: false, reason: "different_direction" };

  // Every pair must be close, so a chain of "nearby" places can't drift apart.
  for (let i = 0; i < trips.length; i++) {
    for (let j = i + 1; j < trips.length; j++) {
      if (!sameDestination(trips[i], trips[j])) return { ok: false, reason: "different_destination" };
    }
  }

  // Coming back from an airport: everyone meets at one terminal, so it must
  // be the same one. (Leaving campus, the terminal is only the drop-off, so
  // Terminal 1 and Terminal 2 riders can still share a car.)
  if (first.direction === "TO_CAMPUS" && new Set(trips.map((t) => t.airportTerminal).filter(Boolean)).size > 1) {
    return { ok: false, reason: "different_terminal" };
  }

  const window = intersectWindows(trips.map(windowOf));
  if (!window) return { ok: false, reason: "no_time_overlap" };

  const fit = fitsInOneCar(trips, groupCarSize(trips, size));
  if (!fit.ok) return { ok: false, reason: fit.reason };

  if (!sameGenderOk(trips)) return { ok: false, reason: "gender_mismatch" };

  if (!appSplitOk(trips)) return { ok: false, reason: "app_split_required" };

  // Someone has to be able to book with everyone else paying them
  // (Uber Split Fare, or a shared Venmo / Cash App / Zelle).
  if (trips.every((t) => t.payApps) && !canSplitFare(trips.map((t) => ({ payApps: t.payApps! })))) {
    return { ok: false, reason: "no_way_to_pay" };
  }

  return { ok: true, window };
}

/**
 * Women-only rides (the `sameGenderOnly` box, which only women can tick): if
 * anyone in the group asked for one, every rider must be a woman (from the
 * private gender in their profile). Riders who didn't set a gender can't join.
 */
export function sameGenderOk(trips: Pick<MatchableTrip, "sameGenderOnly" | "riderGender">[]): boolean {
  if (!trips.some((t) => t.sameGenderOnly)) return true;
  return trips.every((t) => t.riderGender === "WOMAN");
}

/**
 * "Uber Split Fare only" rides: if anyone asked for one, every rider must have
 * said they'll accept Uber Split Fare (the "Uber app" box in their profile).
 */
export function appSplitOk(trips: Pick<MatchableTrip, "appSplitOnly" | "canUberSplit">[]): boolean {
  if (!trips.some((t) => t.appSplitOnly)) return true;
  return trips.every((t) => t.canUberSplit);
}

/** Friendly explanations for each failure, shown in the app. */
export const MATCH_FAILURE_MESSAGES: Record<MatchFailure, string> = {
  same_person: "That's your own trip.",
  different_school: "That trip is at a different school.",
  different_direction: "You're going in opposite directions.",
  different_destination: "Your destinations are too far apart to share a ride.",
  different_terminal: "You're arriving at different terminals, so you can't meet up.",
  no_time_overlap: `Your departure windows don't overlap by at least ${MIN_OVERLAP_MINUTES} minutes.`,
  too_many_people: "There wouldn't be enough seats for everyone.",
  too_much_luggage: "All the luggage wouldn't fit in one car.",
  gender_mismatch: "This is a women-only ride, so it can't be shared with you.",
  no_way_to_pay:
    "You couldn't pay each other: you don't share Uber or a payment app (Venmo, Cash App, Zelle). Add one in your profile.",
  app_split_required:
    "Someone in this ride only splits through Uber Split Fare. Tick \"Uber app\" in your profile if you'll accept the Split Fare invite.",
};

export type Match<T> = { trip: T; window: TimeWindow; overlapMinutes: number };

/**
 * Compatible trips for `mine`, best first: the longest shared window wins,
 * then the earliest departure.
 */
export function findMatches<T extends MatchableTrip>(mine: MatchableTrip, candidates: T[]): Match<T>[] {
  const matches: Match<T>[] = [];
  for (const trip of candidates) {
    const result = checkGroup([mine, trip]);
    if (result.ok) matches.push({ trip, window: result.window, overlapMinutes: minutesIn(result.window) });
  }
  return matches.sort(
    (a, b) => b.overlapMinutes - a.overlapMinutes || a.window.start.getTime() - b.window.start.getTime(),
  );
}
