import { describe, expect, it } from "vitest";
import { estimateDriveMinutes, trafficAt } from "./travel-time";

const TZ = "America/Los_Angeles";
// Stanford → SFO is about 31 km in a straight line.
const SFO_KM = 31;

describe("travel time", () => {
  it("knows rush hour, daytime and night", () => {
    expect(trafficAt(new Date("2026-12-14T16:30:00Z"), TZ)).toBe("rush"); // Mon 8:30am
    expect(trafficAt(new Date("2026-12-14T20:00:00Z"), TZ)).toBe("day"); // Mon noon
    expect(trafficAt(new Date("2026-12-13T16:30:00Z"), TZ)).toBe("day"); // Sun 8:30am: no rush
    expect(trafficAt(new Date("2026-12-14T07:00:00Z"), TZ)).toBe("night"); // Sun 11pm
  });

  it("takes longer in rush hour than at night", () => {
    const rush = estimateDriveMinutes(SFO_KM, new Date("2026-12-14T16:30:00Z"), TZ);
    const night = estimateDriveMinutes(SFO_KM, new Date("2026-12-14T07:00:00Z"), TZ);
    expect(rush).toBeGreaterThan(night);
    expect(rush).toBe(90); // 40 km at 32 km/h + 10 min, rounded up to 5
    expect(night).toBe(55);
  });

  it("never goes below 15 minutes", () => {
    expect(estimateDriveMinutes(1, new Date("2026-12-14T07:00:00Z"), TZ)).toBe(15);
  });
});
