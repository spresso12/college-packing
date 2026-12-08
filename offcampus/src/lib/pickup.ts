// Pickup planning for a pool: where the car picks everyone up, and when.
//
// Leaving campus:   pickup is a campus spot (members can suggest one when
//                   they post), drop-offs are airport terminals.
// Coming back:      pickup is at the airport terminal (or the place itself),
//                   drop-offs are campus spots.
//
// These are pure functions so they're easy to test (see pickup.test.ts).
import type { TripDirection } from "@prisma/client";
import { addDays, isTimeString, localDateString, zonedToUtc } from "./time";

export type PickupChoice = {
  value: string; // what the <select> sends, e.g. "campus:abc123" or "terminal:Terminal 2"
  label: string;
};

type CampusSpot = { id: string; name: string };

/** The pickup spots an organizer can choose from. */
export function pickupChoices(opts: {
  direction: TripDirection;
  placeName: string;
  terminals: string[]; // the airport's terminals (empty for non-airports)
  campusSpots: CampusSpot[];
  suggestedSpotIds?: string[]; // spots members picked, listed first
}): PickupChoice[] {
  const { direction, placeName, terminals, campusSpots, suggestedSpotIds = [] } = opts;

  if (direction === "FROM_CAMPUS") {
    const suggested = campusSpots.filter((s) => suggestedSpotIds.includes(s.id));
    const rest = campusSpots.filter((s) => !suggestedSpotIds.includes(s.id));
    return [
      ...suggested.map((s) => ({ value: `campus:${s.id}`, label: `${s.name} (a rider's pick)` })),
      ...rest.map((s) => ({ value: `campus:${s.id}`, label: s.name })),
      { value: "other", label: "Somewhere else…" },
    ];
  }

  // Coming back to campus: meet at the airport terminal, or at the place.
  if (terminals.length > 0) {
    return [
      ...terminals.map((t) => ({ value: `terminal:${t}`, label: `${t} arrivals` })),
      { value: "other", label: "Somewhere else…" },
    ];
  }
  return [
    { value: "place", label: `At ${placeName}` },
    { value: "other", label: "Somewhere else…" },
  ];
}

/**
 * Turns a time typed by the organizer ("14:30", school-local) into a Date
 * inside the pool's window. The window is at most 6 hours but may cross
 * midnight, so we try the window's start day and the next day.
 * Returns null if the time isn't inside the window.
 */
export function pickupTimeInWindow(time: string, window: { start: Date; end: Date }, timeZone: string): Date | null {
  if (!isTimeString(time)) return null;
  const startDay = localDateString(window.start, timeZone);
  for (const day of [startDay, addDays(startDay, 1)]) {
    const t = zonedToUtc(day, time, timeZone);
    if (t >= window.start && t <= window.end) return t;
  }
  return null;
}

/** True if a saved pickup time no longer fits the (possibly changed) window. */
export function pickupOutsideWindow(pickupTime: Date | null, window: { start: Date; end: Date }): boolean {
  return pickupTime !== null && (pickupTime < window.start || pickupTime > window.end);
}
