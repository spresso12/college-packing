import { describe, expect, it } from "vitest";
import { addDays, defaultTripWindow, formatDayLabel, isTimeString, localDateString, localTimeString, zonedToUtc } from "./time";

const LA = "America/Los_Angeles";

describe("zonedToUtc", () => {
  it("converts winter (PST, UTC-8) times", () => {
    expect(zonedToUtc("2026-12-12", "06:00", LA).toISOString()).toBe("2026-12-12T14:00:00.000Z");
  });

  it("converts summer (PDT, UTC-7) times", () => {
    expect(zonedToUtc("2026-07-01", "06:00", LA).toISOString()).toBe("2026-07-01T13:00:00.000Z");
  });

  it("handles late evening that is already 'tomorrow' in UTC", () => {
    expect(zonedToUtc("2026-12-12", "23:30", LA).toISOString()).toBe("2026-12-13T07:30:00.000Z");
  });

  it("works the day daylight saving ends (Nov 1, 2026)", () => {
    // Noon on the changeover day is already back on PST.
    expect(zonedToUtc("2026-11-01", "12:00", LA).toISOString()).toBe("2026-11-01T20:00:00.000Z");
  });

  it("round-trips with localDateString / localTimeString", () => {
    const d = zonedToUtc("2027-03-20", "17:45", LA);
    expect(localDateString(d, LA)).toBe("2027-03-20");
    expect(localTimeString(d, LA)).toBe("17:45");
  });
});

describe("addDays", () => {
  it("rolls over months and years", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29"); // leap year
    expect(addDays("2026-12-07", -7)).toBe("2026-11-30");
  });
});

describe("formatDayLabel", () => {
  const now = zonedToUtc("2026-12-07", "09:00", LA);
  it("says Today and Tomorrow", () => {
    expect(formatDayLabel(zonedToUtc("2026-12-07", "22:00", LA), LA, now)).toBe("Today");
    expect(formatDayLabel(zonedToUtc("2026-12-08", "06:00", LA), LA, now)).toBe("Tomorrow");
  });
  it("uses a short date further out", () => {
    expect(formatDayLabel(zonedToUtc("2026-12-12", "06:00", LA), LA, now)).toBe("Sat, Dec 12");
  });
});

describe("isTimeString", () => {
  it("accepts HH:MM only", () => {
    expect(isTimeString("06:30")).toBe(true);
    expect(isTimeString("23:59")).toBe(true);
    expect(isTimeString("24:00")).toBe(false);
    expect(isTimeString("6:30")).toBe(false);
  });
});

describe("defaultTripWindow", () => {
  const tz = "America/Los_Angeles";
  // Builds a moment from Stanford wall-clock time.
  const at = (time: string) => zonedToUtc("2026-12-12", time, tz);

  it("rounds to the nearest 15 minutes and adds 2 hours", () => {
    expect(defaultTripWindow(at("15:07"), tz)).toEqual({ date: "2026-12-12", earliest: "15:00", latest: "17:00" });
    expect(defaultTripWindow(at("15:08"), tz)).toEqual({ date: "2026-12-12", earliest: "15:15", latest: "17:15" });
  });

  it("ends at 23:45 instead of running past midnight", () => {
    expect(defaultTripWindow(at("22:40"), tz)).toEqual({ date: "2026-12-12", earliest: "22:45", latest: "23:45" });
    expect(defaultTripWindow(at("23:44"), tz)).toEqual({ date: "2026-12-12", earliest: "23:30", latest: "23:45" });
  });

  it("moves to the next day just before midnight", () => {
    expect(defaultTripWindow(at("23:55"), tz)).toEqual({ date: "2026-12-13", earliest: "00:00", latest: "02:00" });
  });
});
