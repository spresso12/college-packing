// Does a group of riders (and their bags) fit in one Uber/Lyft car?
//
// Two car sizes (the pool's carSize):
//   STANDARD = UberX / Lyft:        up to 4 passengers, trunk holds 6 units
//   XL       = UberXL / Lyft XL:    up to 6 passengers, trunk holds 8 units
//
// The rule, in plain words:
//   - Luggage is counted in "units": a large (checked) suitcase = 2, a backpack/carry-on = 1.
//   - The trunk holds 6 units in a regular car (about 3 large suitcases), 8 in an XL.
//   - Every empty seat can hold 2 more units (one suitcase on the seat).
// So more luggage means fewer people can fit. Bigger groups book an XL.

export type CarSize = "STANDARD" | "XL";

export const CARS: Record<CarSize, { passengers: number; trunkUnits: number; name: string }> = {
  STANDARD: { passengers: 4, trunkUnits: 6, name: "Regular car" },
  XL: { passengers: 6, trunkUnits: 8, name: "UberXL" },
};

/** A regular car's seats. */
export const MAX_PASSENGERS = CARS.STANDARD.passengers;
/**
 * The most people one student can bring: 3. A group of 4 already fills a car,
 * so they don't need to match with anyone.
 */
export const MAX_PARTY = MAX_PASSENGERS - 1;
export const TRUNK_UNITS = CARS.STANDARD.trunkUnits;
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
export function luggageCapacity(passengers: number, size: CarSize = "STANDARD"): number {
  const car = CARS[size];
  return car.trunkUnits + EMPTY_SEAT_UNITS * Math.max(0, car.passengers - passengers);
}

export type FitResult = { ok: true } | { ok: false; reason: "too_many_people" | "too_much_luggage" };

/** Checks whether all these groups fit together in one car of this size. */
export function fitsInOneCar(groups: RiderGroup[], size: CarSize = "STANDARD"): FitResult {
  const passengers = groups.reduce((sum, g) => sum + g.partySize, 0);
  if (passengers > CARS[size].passengers) return { ok: false, reason: "too_many_people" };

  const units = groups.reduce((sum, g) => sum + luggageUnits(g), 0);
  if (units > luggageCapacity(passengers, size)) return { ok: false, reason: "too_much_luggage" };

  return { ok: true };
}

/** Seats still open in a car that already carries these groups (0 if full). */
export function seatsLeft(groups: RiderGroup[], size: CarSize = "STANDARD"): number {
  const passengers = groups.reduce((sum, g) => sum + g.partySize, 0);
  const units = groups.reduce((sum, g) => sum + luggageUnits(g), 0);
  let seats = 0;
  // Try adding one more bag-less person at a time until it no longer fits.
  while (passengers + seats < CARS[size].passengers && units <= luggageCapacity(passengers + seats + 1, size)) {
    seats++;
  }
  return seats;
}
