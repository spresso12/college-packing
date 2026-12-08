// Rough fare estimates. These are NOT real prices: the UI always labels them
// "estimate" and tells students to check Uber/Lyft.
//
// If any rider typed in a fare (from the Uber/Lyft app), we use that instead.

/** Roads aren't straight: real driving distance is ~30% longer than a straight line. */
export const ROAD_FACTOR = 1.3;

/** An UberXL / Lyft XL usually costs about 1.6× an UberX for the same trip. */
export const XL_PRICE_FACTOR = 1.6;

// Very simple UberX-style pricing, in cents. Low = quiet time, high = busier.
const LOW = { base: 500, perKm: 110, minimum: 1000 };
const HIGH = { base: 800, perKm: 160, minimum: 1500 };

export type FareRange = { lowCents: number; highCents: number; source: "riders" | "distance" };

const roundToDollar = (cents: number) => Math.round(cents / 100) * 100;

/** Fare for the whole car, from straight-line distance in km. */
export function estimateFareFromDistance(straightLineKm: number): FareRange {
  const roadKm = straightLineKm * ROAD_FACTOR;
  return {
    lowCents: roundToDollar(Math.max(LOW.minimum, LOW.base + LOW.perKm * roadKm)),
    highCents: roundToDollar(Math.max(HIGH.minimum, HIGH.base + HIGH.perKm * roadKm)),
    source: "distance",
  };
}

/** Uses riders' own estimates when there are any (±10%), otherwise distance. */
export function estimateFare(riderEstimatesCents: number[], straightLineKm: number): FareRange {
  const estimates = riderEstimatesCents.filter((c) => c > 0);
  if (estimates.length === 0) return estimateFareFromDistance(straightLineKm);
  const average = estimates.reduce((a, b) => a + b, 0) / estimates.length;
  return { lowCents: roundToDollar(average * 0.9), highCents: roundToDollar(average * 1.1), source: "riders" };
}

/** The same estimate for a bigger car (riders' quotes are for a regular car). */
export function fareForCarSize(fare: FareRange, size: "STANDARD" | "XL"): FareRange {
  if (size === "STANDARD") return fare;
  return {
    ...fare,
    lowCents: roundToDollar(fare.lowCents * XL_PRICE_FACTOR),
    highCents: roundToDollar(fare.highCents * XL_PRICE_FACTOR),
  };
}

/** Each person's share if `riders` people split the fare evenly. Whole dollars. */
export function perPersonRange(fare: FareRange, riders: number): { low: number; high: number } {
  const n = Math.max(1, riders);
  return { low: Math.floor(fare.lowCents / n / 100), high: Math.ceil(fare.highCents / n / 100) };
}

/** "$12–19" (or "$15" when the range is a single number). */
export function formatRange(range: { low: number; high: number }): string {
  return range.low === range.high ? `$${range.low}` : `$${range.low}–${range.high}`;
}
