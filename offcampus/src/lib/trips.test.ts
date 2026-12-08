import { describe, expect, it } from "vitest";
import { isLateNight, sortForBoard } from "./trips";
import { zonedToUtc } from "./time";

const LA = "America/Los_Angeles";
const trip = (name: string, time: string, category: string | null) => ({
  name,
  earliestDeparture: zonedToUtc("2026-12-12", time, LA),
  hotspot: category ? { category } : null,
});

describe("sortForBoard", () => {
  const trips = [trip("city", "08:00", "CITY"), trip("sfo", "12:00", "AIRPORT"), trip("custom", "09:00", null)];

  it("sorts by time normally", () => {
    expect(sortForBoard(trips, false).map((t) => t.name)).toEqual(["city", "custom", "sfo"]);
  });

  it("puts airport trips first in break mode", () => {
    expect(sortForBoard(trips, true).map((t) => t.name)).toEqual(["sfo", "city", "custom"]);
  });
});

describe("isLateNight", () => {
  const window = (start: string, end: string) => ({
    earliestDeparture: zonedToUtc("2026-12-12", start, LA),
    latestDeparture: zonedToUtc("2026-12-12", end, LA),
  });

  it("flags windows touching 10pm–6am local time", () => {
    expect(isLateNight(window("05:00", "06:30"), LA)).toBe(true);
    expect(isLateNight(window("21:00", "22:30"), LA)).toBe(true);
  });

  it("doesn't flag daytime trips", () => {
    expect(isLateNight(window("06:00", "21:00"), LA)).toBe(false);
  });
});
