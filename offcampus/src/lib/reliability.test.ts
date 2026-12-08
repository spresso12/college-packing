import { describe, expect, it } from "vitest";
import { cancelType, clampScore, departureOf, isLateCancel, reliabilityLabel } from "./reliability";

const HOUR = 3600_000;
const now = new Date("2026-12-12T12:00:00Z");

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

describe("isLateCancel", () => {
  it("is free 3 or more hours before", () => {
    expect(isLateCancel(new Date(now.getTime() + 3 * HOUR), now)).toBe(false);
    expect(isLateCancel(new Date(now.getTime() + 24 * HOUR), now)).toBe(false);
  });
  it("is late inside 3 hours, or after departure", () => {
    expect(isLateCancel(new Date(now.getTime() + 2.9 * HOUR), now)).toBe(true);
    expect(isLateCancel(new Date(now.getTime() - HOUR), now)).toBe(true);
  });
});

describe("cancelType", () => {
  const soon = new Date(now.getTime() + HOUR);
  const later = new Date(now.getTime() + 10 * HOUR);
  it("is free when nobody else is in the pool", () => {
    expect(cancelType({ othersInPool: 0, departure: soon, now })).toBeNull();
  });
  it("is an on-time cancel early, a late cancel close to departure", () => {
    expect(cancelType({ othersInPool: 1, departure: later, now })).toBe("ON_TIME_CANCEL");
    expect(cancelType({ othersInPool: 2, departure: soon, now })).toBe("LATE_CANCEL");
  });
});

describe("scores", () => {
  it("stays between 0 and 100", () => {
    expect(clampScore(-5)).toBe(0);
    expect(clampScore(104)).toBe(100);
    expect(clampScore(77)).toBe(77);
  });
  it("has a friendly label", () => {
    expect(reliabilityLabel(100)).toBe("Reliable");
    expect(reliabilityLabel(80)).toBe("Mostly reliable");
    expect(reliabilityLabel(60)).toBe("Some late cancels");
    expect(reliabilityLabel(30)).toBe("Often cancels");
  });
});
