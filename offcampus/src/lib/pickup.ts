// Meeting-spot planning for a pool: where riders meet in person (then one
// books the car), and when.
//
// Leaving campus:   a campus meeting spot (riders can suggest one when they post).
// Coming back:      the airport terminal, or a meeting spot at that place
//                   (e.g. Palo Alto Transit Center), or somewhere specific.
//
// These are pure functions so they're easy to test (see pickup.test.ts).
import type { TripDirection } from "@prisma/client";
import { addDays, isTimeString, localDateString, zonedToUtc } from "./time";

export type PickupChoice = {
  value: string; // what the <select> sends, e.g. "spot:abc123" or "terminal:Terminal 2"
  label: string;
};

type Spot = { id: string; name: string };

/** The meeting spots an organizer can choose from. */
export function pickupChoices(opts: {
  direction: TripDirection;
  terminals: string[]; // the airport's terminals (empty for non-airports)
  campusSpots: Spot[];
  placeSpots?: Spot[]; // meeting spots at the destination, for rides back
  suggestedSpotIds?: string[]; // spots members picked, listed first
}): PickupChoice[] {
  const { direction, terminals, campusSpots, placeSpots = [], suggestedSpotIds = [] } = opts;
  const auto = { value: "auto", label: "Let OffCampus choose (riders' most common pick)" };
  const other = { value: "other", label: "Somewhere specific (landmark + street)…" };

  if (direction === "FROM_CAMPUS") {
    const suggested = campusSpots.filter((s) => suggestedSpotIds.includes(s.id));
    const rest = campusSpots.filter((s) => !suggestedSpotIds.includes(s.id));
    return [
      auto,
      ...suggested.map((s) => ({ value: `spot:${s.id}`, label: `${s.name} (a rider's pick)` })),
      ...rest.map((s) => ({ value: `spot:${s.id}`, label: s.name })),
      other,
    ];
  }

  // Coming back to campus: meet at the airport terminal, or a spot at the place.
  if (terminals.length > 0) {
    return [auto, ...terminals.map((t) => ({ value: `terminal:${t}`, label: `${t} arrivals` })), other];
  }
  return [
    ...(placeSpots.length ? [auto] : []),
    ...placeSpots.map((s) => ({ value: `spot:${s.id}`, label: s.name })),
    other,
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

/**
 * The leave time the app picks for a pool: the start of the shared window
 * rounded UP to the next 15 minutes. The window starts at the latest
 * "earliest" time in the group, so that's the first moment everyone is ready.
 *   window 1:05–3:00 PM  ->  1:15 PM
 * Never in the past: posted at 3:10 for "3:00–4:00", it leaves at 3:15 (a
 * leave time that already passed would close the ride to new people).
 */
export function autoPickupTime(window: { start: Date; end: Date }, now: Date = new Date()): Date {
  const QUARTER = 15 * 60_000;
  const from = Math.max(window.start.getTime(), now.getTime());
  const rounded = Math.ceil(from / QUARTER) * QUARTER;
  return new Date(rounded <= window.end.getTime() ? rounded : Math.min(from, window.end.getTime()));
}
