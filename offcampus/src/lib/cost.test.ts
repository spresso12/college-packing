import { describe, expect, it } from "vitest";
import { estimateFare, estimateFareFromDistance, fareForCarSize, formatRange, perPersonRange } from "./cost";

describe("estimateFareFromDistance", () => {
  it("gives a plausible campus-to-SFO range (~23 km straight line)", () => {
    const fare = estimateFareFromDistance(23);
    expect(fare.source).toBe("distance");
    expect(fare.lowCents).toBeGreaterThanOrEqual(3000);
    expect(fare.highCents).toBeLessThanOrEqual(7000);
    expect(fare.highCents).toBeGreaterThan(fare.lowCents);
  });

  it("never goes below the minimum fare", () => {
    expect(estimateFareFromDistance(0.5)).toEqual({ lowCents: 1000, highCents: 1500, source: "distance" });
  });
});

describe("estimateFare", () => {
  it("prefers riders' own estimates, ±10%", () => {
    expect(estimateFare([6000, 4000], 23)).toEqual({ lowCents: 4500, highCents: 5500, source: "riders" });
  });

  it("falls back to distance with no rider estimates", () => {
    expect(estimateFare([], 23).source).toBe("distance");
  });
});

describe("perPersonRange", () => {
  it("splits evenly and rounds outward to whole dollars", () => {
    expect(perPersonRange({ lowCents: 4000, highCents: 6000, source: "distance" }, 3)).toEqual({ low: 13, high: 20 });
  });

  it("treats 0 riders as 1", () => {
    expect(perPersonRange({ lowCents: 4000, highCents: 6000, source: "distance" }, 0)).toEqual({ low: 40, high: 60 });
  });
});

describe("formatRange", () => {
  it("formats ranges and single values", () => {
    expect(formatRange({ low: 13, high: 20 })).toBe("$13–20");
    expect(formatRange({ low: 15, high: 15 })).toBe("$15");
  });
});

describe("UberXL fares", () => {
  it("costs about 1.6x a regular car, and a regular car is unchanged", () => {
    const fare = { lowCents: 5000, highCents: 7000, source: "distance" as const };
    expect(fareForCarSize(fare, "STANDARD")).toBe(fare);
    expect(fareForCarSize(fare, "XL")).toEqual({ lowCents: 8000, highCents: 11200, source: "distance" });
  });
});
