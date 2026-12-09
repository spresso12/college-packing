import { describe, expect, it } from "vitest";
import { clampScore, departureOf, RELIABILITY_DELTAS, shownScore } from "./reliability";

describe("departureOf", () => {
  it("uses the pickup time when one is set", () => {
    const pickup = new Date("2026-12-12T15:15:00Z");
    expect(departureOf({ pickupTime: pickup, windowStart: new Date("2026-12-12T15:00:00Z") })).toEqual(pickup);
  });
  it("falls back to the start of the window", () => {
    const start = new Date("2026-12-12T15:00:00Z");
    expect(departureOf({ pickupTime: null, windowStart: start })).toEqual(start);
  });
});



describe("scores", () => {
  it("stays between 0 and 100", () => {
    expect(clampScore(-5)).toBe(0);
    expect(clampScore(104)).toBe(100);
    expect(clampScore(77)).toBe(77);
  });
  it("shows 'New rider' (null) until someone has finished a ride or been reported", () => {
    expect(shownScore({ reliabilityScore: 100, completedRides: 0 })).toBeNull();
    expect(shownScore({ reliabilityScore: 80, completedRides: 0 })).toBe(80); // reported by a co-rider
    expect(shownScore({ reliabilityScore: 100, completedRides: 3 })).toBe(100);
  });
  it("only co-rider reports lower the score (leaving at the last minute is one)", () => {
    expect(RELIABILITY_DELTAS.LATE_CANCEL).toBe(-10);
    expect(RELIABILITY_DELTAS.NO_SHOW).toBeLessThan(0);
    expect(RELIABILITY_DELTAS.UNPAID_SHARE).toBeLessThan(0);
  });
});


