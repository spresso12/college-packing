import { describe, expect, it } from "vitest";
import { averageSavings, hourHistogram, matchRate, poolFareCents, recentWeeks, topDestinationsByWeek, weekStart } from "./analytics";
import { zonedToUtc } from "./time";

const TZ = "America/Los_Angeles";
const at = (date: string, time = "12:00") => zonedToUtc(date, time, TZ);

describe("matchRate", () => {
  it("rounds to a whole percent", () => {
    expect(matchRate(1, 3)).toBe(33);
    expect(matchRate(2, 2)).toBe(100);
  });
  it("is null with no data", () => {
    expect(matchRate(0, 0)).toBeNull();
  });
});

describe("averageSavings", () => {
  it("compares each rider's share with booking alone", () => {
    // $60 for 3 seats: each pays $20 instead of $60 → saves $40.
    expect(averageSavings([{ fareCents: 6000, seats: 3 }])).toEqual({ riders: 3, totalCents: 12000, perRiderCents: 4000 });
  });
  it("averages over all riders in all pools", () => {
    // Pool 1: 2 riders save $20 each. Pool 2: 4 riders save $30 each. → (40 + 120) / 6
    const result = averageSavings([
      { fareCents: 4000, seats: 2 },
      { fareCents: 4000, seats: 4 },
    ]);
    expect(result.perRiderCents).toBe(Math.round(16000 / 6));
  });
  it("skips pools with no fare or one rider", () => {
    expect(averageSavings([{ fareCents: null, seats: 3 }, { fareCents: 5000, seats: 1 }])).toEqual({ riders: 0, totalCents: 0, perRiderCents: null });
  });
});

describe("poolFareCents", () => {
  it("prefers the real fare, then the middle of the estimate", () => {
    expect(poolFareCents({ actualFareCents: 5500, estFareLowCents: 4000, estFareHighCents: 6000 })).toBe(5500);
    expect(poolFareCents({ actualFareCents: null, estFareLowCents: 4000, estFareHighCents: 6000 })).toBe(5000);
    expect(poolFareCents({ actualFareCents: null, estFareLowCents: null, estFareHighCents: null })).toBeNull();
  });
});

describe("hourHistogram", () => {
  it("counts departures by local hour", () => {
    const hours = hourHistogram([at("2026-12-12", "05:30"), at("2026-12-12", "05:59"), at("2026-12-12", "23:15")], TZ);
    expect(hours).toHaveLength(24);
    expect(hours[5]).toBe(2);
    expect(hours[23]).toBe(1);
    expect(hours.reduce((a, b) => a + b, 0)).toBe(3);
  });
});

describe("weeks", () => {
  it("finds the Monday of the week", () => {
    expect(weekStart(at("2026-12-09"), TZ)).toBe("2026-12-07"); // Wednesday → Monday
    expect(weekStart(at("2026-12-07"), TZ)).toBe("2026-12-07"); // Monday stays
    expect(weekStart(at("2026-12-13"), TZ)).toBe("2026-12-07"); // Sunday belongs to the week before
  });
  it("uses the school's local date, not UTC", () => {
    // 11pm Sunday in California is already Monday in UTC.
    expect(weekStart(at("2026-12-13", "23:00"), TZ)).toBe("2026-12-07");
  });
  it("lists recent weeks oldest first", () => {
    expect(recentWeeks(at("2026-12-09"), TZ, 3)).toEqual(["2026-11-23", "2026-11-30", "2026-12-07"]);
  });
});

describe("topDestinationsByWeek", () => {
  const weeks = ["2026-11-30", "2026-12-07"];
  const trips = [
    { destination: "SFO", createdAt: at("2026-12-01") },
    { destination: "SFO", createdAt: at("2026-12-08") },
    { destination: "SFO", createdAt: at("2026-12-09") },
    { destination: "Half Moon Bay", createdAt: at("2026-12-08") },
    { destination: "SJC", createdAt: at("2026-11-01") }, // too old: ignored
  ];
  it("counts per destination per week, most popular first", () => {
    expect(topDestinationsByWeek(trips, weeks, TZ)).toEqual([
      { destination: "SFO", counts: [1, 2], total: 3 },
      { destination: "Half Moon Bay", counts: [0, 1], total: 1 },
    ]);
  });
  it("keeps only the top N", () => {
    expect(topDestinationsByWeek(trips, weeks, TZ, 1)).toHaveLength(1);
  });
});
