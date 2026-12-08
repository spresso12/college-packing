// "Meet, then book": riders meet in person at a landmark first, and only
// then does one of them call the Uber/Lyft. (Before the car is called there's
// no license plate to look for, so riders need to find each other.)

/** The meeting-spot check-in ("I'm here") opens this long before pickup. */
export const MEET_OPENS_MINUTES = 60;

/** Longest "how to find me" note, e.g. "red jacket, big blue suitcase". */
export const FIND_ME_MAX = 80;

/** When "I'm at the meeting spot" opens: an hour before the pickup time (or the window, if no time is set). */
export function meetOpensAt(pool: { pickupTime: Date | null; windowStart: Date }): Date {
  return new Date((pool.pickupTime ?? pool.windowStart).getTime() - MEET_OPENS_MINUTES * 60_000);
}

/** "2 of 3 here" plus whether everyone is. */
export function meetProgress(members: { atMeetingSpotAt: Date | null }[]) {
  const here = members.filter((m) => m.atMeetingSpotAt).length;
  return { here, total: members.length, everyoneHere: members.length > 0 && here === members.length };
}

// ─────────────── Choosing the meeting spot ───────────────
// The app picks the pool's meeting spot itself, so riders don't have to
// negotiate in chat. The organizer can still change it.

/** A destination spot this close to a custom place counts as "at" that place. */
export const NEARBY_SPOT_KM = 1;

/** Airports only let Uber/Lyft pick up in a signed rideshare zone. */
export const AIRPORT_MEET_NOTE =
  "Meet at baggage claim, then walk together to the rideshare pickup zone (follow the \"Rideshare\" signs). Once you're all there, one of you calls the Uber or Lyft.";

/**
 * Exactly where riders coming back meet at each airport terminal: ONE sign
 * at that terminal's Uber/Lyft pickup zone, so everyone stands in the same place.
 * Once you're all there, one of you calls the Uber or Lyft right from that spot.
 * Keyed by hotspot slug, then terminal name (must match prisma/schools.ts).
 * Zones from SFO's "Lyft/Uber/Wingz Rides" page and SJC's "App-Based
 * Rideshares" page (checked Dec 2026). The app may assign a zone a few steps
 * away; walk there together after you've met.
 */
export type TerminalSpot = { spot: string; note: string };
const AIRPORT_PICKUPS: Record<string, Record<string, TerminalSpot>> = {
  sfo: {
    "Terminal 1": {
      spot: "SFO Terminal 1 Uber/Lyft pickup: Domestic Garage Level 5, Zone B",
      note: "This is where Uber and Lyft pick up for Terminal 1. Get your bags at baggage claim, then follow the \"Ride App Pickup\" signs to the Domestic Garage and take the elevator to Level 5. Wait by the Zone B sign.",
    },
    "Terminal 2": {
      spot: "SFO Terminal 2 Uber/Lyft pickup: Domestic Garage Level 5, Zone D",
      note: "This is where Uber and Lyft pick up for Terminal 2. Get your bags at baggage claim, then follow the \"Ride App Pickup\" signs to the Domestic Garage and take the elevator to Level 5. Wait by the Zone D sign.",
    },
    "Terminal 3": {
      spot: "SFO Terminal 3 Uber/Lyft pickup: Domestic Garage Level 5, Zone E",
      note: "This is where Uber and Lyft pick up for Terminal 3. Get your bags at baggage claim, then follow the \"Ride App Pickup\" signs to the Domestic Garage and take the elevator to Level 5. Wait by the Zone E sign.",
    },
    International: {
      spot: "SFO International Terminal Uber/Lyft pickup: Departures level, center island, Zone 14",
      note: "This is where Uber and Lyft pick up for the International Terminal. Get your bags at baggage claim, then go up to the Departures (ticketing) level and cross to the center island of the roadway. Wait by the Zone 14 sign.",
    },
  },
  sjc: {
    "Terminal A": {
      spot: "SJC Terminal A Uber/Lyft pickup: Ground Transportation Island, Stop 1",
      note: "This is where Uber and Lyft pick up for Terminal A. Get your bags at baggage claim, walk out to the arrivals curb and cross to the Ground Transportation Island. Wait by the Stop 1 sign.",
    },
    "Terminal B": {
      spot: "SJC Terminal B Uber/Lyft pickup: arrivals curb, Stop 8",
      note: "This is where Uber and Lyft pick up for Terminal B. Get your bags at baggage claim and walk out to the arrivals curb, just past baggage claim. Wait by the Stop 8 sign (Lyft picks up at Stop 10, a few steps along).",
    },
  },
};

/** Every terminal's meeting spot at one airport, e.g. for the ride form. */
export function terminalSpots(airportSlug: string | null | undefined): Record<string, TerminalSpot> {
  return (airportSlug && AIRPORT_PICKUPS[airportSlug]) || {};
}

/** The exact meeting spot at one terminal, or a general one if we don't have it. */
export function airportMeetSpot(airport: { slug: string; name: string }, terminal: string): TerminalSpot {
  return AIRPORT_PICKUPS[airport.slug]?.[terminal] ?? { spot: `${airport.name}, ${terminal} arrivals`, note: AIRPORT_MEET_NOTE };
}

/** The meeting note for one airport terminal, or the general one if we don't have it. */
export function airportMeetNote(airportSlug: string | null | undefined, terminal: string): string {
  return (airportSlug && AIRPORT_PICKUPS[airportSlug]?.[terminal]?.note) || AIRPORT_MEET_NOTE;
}

type SpotLite = { id: string; sortOrder: number; name: string };

export type AutoPick = { kind: "spot"; spotId: string } | { kind: "terminal"; terminal: string } | null;

/** The most common value (ignoring nulls). Ties go to whichever comes first in `order`. */
function mostCommon(values: (string | null)[], order: string[]): string | null {
  const counts = new Map<string, number>();
  for (const v of values) if (v && order.includes(v)) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best: string | null = null;
  for (const v of order) if ((counts.get(v) ?? 0) > (best ? counts.get(best)! : 0)) best = v;
  return best;
}

/**
 * Which meeting spot the app suggests for a pool.
 *   Leaving campus: the campus spot most riders picked; if nobody picked one, the first spot.
 *   Back from an airport: the terminal most riders arrive at (no guess if nobody said).
 *   Back from anywhere else: the first meeting spot at that place, if there is one.
 * Returns null when the organizer has to choose (e.g. a custom address with no spots nearby).
 */
export function autoMeetingSpot(opts: {
  direction: "FROM_CAMPUS" | "TO_CAMPUS";
  campusSpots: SpotLite[];
  placeSpots: SpotLite[];
  terminals: string[];
  riderSpotIds: (string | null)[];
  riderTerminals: (string | null)[];
}): AutoPick {
  const bySort = (spots: SpotLite[]) => [...spots].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  if (opts.direction === "FROM_CAMPUS") {
    const ordered = bySort(opts.campusSpots);
    const picked = mostCommon(opts.riderSpotIds, ordered.map((s) => s.id)) ?? ordered[0]?.id;
    return picked ? { kind: "spot", spotId: picked } : null;
  }
  if (opts.terminals.length > 0) {
    const terminal = mostCommon(opts.riderTerminals, opts.terminals);
    return terminal ? { kind: "terminal", terminal } : null;
  }
  const first = bySort(opts.placeSpots)[0];
  return first ? { kind: "spot", spotId: first.id } : null;
}

/** The "where exactly" line for a spot, e.g. "On Escondido Rd at the turnaround… Car stops on Escondido Rd." */
export function spotNote(spot: { meetNote: string | null; street: string | null }): string | null {
  if (!spot.meetNote) return spot.street ? `Car stops on ${spot.street}.` : null;
  return spot.street && !spot.meetNote.includes(spot.street) ? `${spot.meetNote} Car stops on ${spot.street}.` : spot.meetNote;
}

/** The chat message posted when the meeting spot is set or changes. */
export function meetingSpotMessage(spot: string, note: string | null, who: string | null, when: string | null): string {
  const lead = who ? `${who} set the meeting spot` : "Meeting spot";
  return `${lead}: ${spot}${when ? ` at ${when}` : ""}${note ? `. ${note}` : ""}`;
}

// ─────────────── Finding each other in a crowd ───────────────
// Each pool gets a "meet code": a color and a word, e.g. "Purple Otter".
// At a busy spot, riders hold up their phone showing it, or ask "Purple Otter?"

const CODE_COLORS = [
  { name: "Purple", hex: "#7c3aed" },
  { name: "Orange", hex: "#ea580c" },
  { name: "Teal", hex: "#0d9488" },
  { name: "Pink", hex: "#db2777" },
  { name: "Blue", hex: "#2563eb" },
  { name: "Green", hex: "#16a34a" },
  { name: "Red", hex: "#dc2626" },
  { name: "Gold", hex: "#ca8a04" },
] as const;
const CODE_WORDS = [
  "Otter", "Falcon", "Maple", "Comet", "Pebble", "Tiger", "Cactus", "Lantern",
  "Walrus", "Rocket", "Mango", "Panda", "Willow", "Koala", "Banjo", "Pretzel",
] as const;

/** The pool's meet code. The same pool always gets the same code. */
export function meetCode(poolId: string): { label: string; hex: string } {
  let hash = 0;
  for (const ch of poolId) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const color = CODE_COLORS[hash % CODE_COLORS.length];
  const word = CODE_WORDS[Math.floor(hash / CODE_COLORS.length) % CODE_WORDS.length];
  return { label: `${color.name} ${word}`, hex: color.hex };
}

/** Longest car description the booker can enter, e.g. "White Toyota Camry · 8ABC123". */
export const CAR_DESCRIPTION_MAX = 60;

/**
 * The one rule everyone must understand: OffCampus only matches you. Nobody
 * has called a car yet. You meet first, then one of you calls the Uber or Lyft.
 * Used in emails, the calendar event and the app.
 */
export const MEET_THEN_CALL =
  "Nobody has called a car yet. Meet your group at the meeting spot at the leave time. Once everyone is there, one of you calls an Uber or Lyft. Don't call it before you've all met up.";
