// Does a group of riders (and their bags) fit in one standard Uber/Lyft car?
//
// The rule, in plain words:
//   - At most 4 passengers.
//   - Luggage is counted in "units": a large (checked) suitcase = 2, a backpack/carry-on = 1.
//   - The trunk holds 6 units (about 3 large suitcases).
//   - Every empty seat can hold 2 more units (one suitcase on the seat).
// So more luggage means fewer people can fit. Bigger groups should book an XL.

export const MAX_PASSENGERS = 4;
export const TRUNK_UNITS = 6;
export const LARGE_BAG_UNITS = 2;
export const SMALL_BAG_UNITS = 1;
export const EMPTY_SEAT_UNITS = 2;

export type RiderGroup = {
  partySize: number; // people in this group
  largeBags: number;
  smallBags: number;
};

export function luggageUnits(group: Pick<RiderGroup, "largeBags" | "smallBags">): number {
  return group.largeBags * LARGE_BAG_UNITS + group.smallBags * SMALL_BAG_UNITS;
}

/** How much luggage a car can take with this many passengers. */
export function luggageCapacity(passengers: number): number {
  return TRUNK_UNITS + EMPTY_SEAT_UNITS * Math.max(0, MAX_PASSENGERS - passengers);
}

export type FitResult = { ok: true } | { ok: false; reason: "too_many_people" | "too_much_luggage" };

/** Checks whether all these groups fit together in one car. */
export function fitsInOneCar(groups: RiderGroup[]): FitResult {
  const passengers = groups.reduce((sum, g) => sum + g.partySize, 0);
  if (passengers > MAX_PASSENGERS) return { ok: false, reason: "too_many_people" };

  const units = groups.reduce((sum, g) => sum + luggageUnits(g), 0);
  if (units > luggageCapacity(passengers)) return { ok: false, reason: "too_much_luggage" };

  return { ok: true };
}

/** Seats still open in a car that already carries these groups (0 if full). */
export function seatsLeft(groups: RiderGroup[]): number {
  const passengers = groups.reduce((sum, g) => sum + g.partySize, 0);
  const units = groups.reduce((sum, g) => sum + luggageUnits(g), 0);
  let seats = 0;
  // Try adding one more bag-less person at a time until it no longer fits.
  while (passengers + seats < MAX_PASSENGERS && units <= luggageCapacity(passengers + seats + 1)) {
    seats++;
  }
  return seats;
}
