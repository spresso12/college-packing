import { describe, expect, it } from "vitest";
import { autoPickupTime, pickupChoices, pickupOutsideWindow, pickupTimeInWindow } from "./pickup";
import { zonedToUtc } from "./time";

const TZ = "America/Los_Angeles";
const spots = [
  { id: "a", name: "Tresidder" },
  { id: "b", name: "The Oval" },
];

describe("pickupChoices", () => {
  it("offers campus spots when leaving campus, riders' picks first", () => {
    const choices = pickupChoices({ direction: "FROM_CAMPUS", terminals: ["T1"], campusSpots: spots, suggestedSpotIds: ["b"] });
    expect(choices.map((c) => c.value)).toEqual(["auto", "spot:b", "spot:a", "other"]);
    expect(choices[1].label).toContain("rider's pick");
  });

  it("offers terminals when coming back from an airport", () => {
    const choices = pickupChoices({ direction: "TO_CAMPUS", terminals: ["Terminal 1", "Terminal 2"], campusSpots: spots });
    expect(choices.map((c) => c.value)).toEqual(["auto", "terminal:Terminal 1", "terminal:Terminal 2", "other"]);
  });

  it("offers the place's meeting spots when coming back from a city", () => {
    const choices = pickupChoices({ direction: "TO_CAMPUS", terminals: [], campusSpots: spots, placeSpots: [{ id: "pa", name: "Transit Center" }] });
    expect(choices.map((c) => c.value)).toEqual(["auto", "spot:pa", "other"]);
  });

  it("asks for somewhere specific when the place has no meeting spots", () => {
    const choices = pickupChoices({ direction: "TO_CAMPUS", terminals: [], campusSpots: spots });
    expect(choices.map((c) => c.value)).toEqual(["other"]);
  });
});

describe("pickupTimeInWindow", () => {
  const window = { start: zonedToUtc("2026-12-12", "09:00", TZ), end: zonedToUtc("2026-12-12", "11:00", TZ) };

  it("accepts a time inside the window", () => {
    expect(pickupTimeInWindow("10:15", window, TZ)).toEqual(zonedToUtc("2026-12-12", "10:15", TZ));
  });

  it("accepts the window edges", () => {
    expect(pickupTimeInWindow("09:00", window, TZ)).toEqual(window.start);
    expect(pickupTimeInWindow("11:00", window, TZ)).toEqual(window.end);
  });

  it("rejects times outside the window or badly formatted", () => {
    expect(pickupTimeInWindow("08:59", window, TZ)).toBeNull();
    expect(pickupTimeInWindow("12:00", window, TZ)).toBeNull();
    expect(pickupTimeInWindow("9am", window, TZ)).toBeNull();
  });

  it("handles windows that cross midnight", () => {
    const late = { start: zonedToUtc("2026-12-12", "22:00", TZ), end: zonedToUtc("2026-12-13", "01:00", TZ) };
    expect(pickupTimeInWindow("00:30", late, TZ)).toEqual(zonedToUtc("2026-12-13", "00:30", TZ));
    expect(pickupTimeInWindow("23:00", late, TZ)).toEqual(zonedToUtc("2026-12-12", "23:00", TZ));
  });
});

describe("pickupOutsideWindow", () => {
  const window = { start: new Date("2026-12-12T17:00:00Z"), end: new Date("2026-12-12T19:00:00Z") };
  it("is false when no time is set or it fits", () => {
    expect(pickupOutsideWindow(null, window)).toBe(false);
    expect(pickupOutsideWindow(new Date("2026-12-12T18:00:00Z"), window)).toBe(false);
  });
  it("is true when the window moved away from it", () => {
    expect(pickupOutsideWindow(new Date("2026-12-12T16:00:00Z"), window)).toBe(true);
  });
});

describe("autoPickupTime", () => {
  const at = (iso: string) => new Date(iso);
  const before = at("2026-12-12T20:00:00Z"); // "now", before these windows start
  it("rounds the window start up to the next 15 minutes", () => {
    expect(autoPickupTime({ start: at("2026-12-12T21:05:00Z"), end: at("2026-12-12T23:00:00Z") }, before)).toEqual(at("2026-12-12T21:15:00Z"));
  });
  it("keeps a start that is already on a quarter hour", () => {
    expect(autoPickupTime({ start: at("2026-12-12T21:30:00Z"), end: at("2026-12-12T23:00:00Z") }, before)).toEqual(at("2026-12-12T21:30:00Z"));
  });
  it("never goes past the end of the window", () => {
    expect(autoPickupTime({ start: at("2026-12-12T21:05:00Z"), end: at("2026-12-12T21:10:00Z") }, before)).toEqual(at("2026-12-12T21:05:00Z"));
  });
  it("is never in the past: starts from now when the window already began", () => {
    // Posted at 3:10 for a 3:00-4:00 window: leaves at 3:15, not 3:00.
    expect(autoPickupTime({ start: at("2026-12-12T23:00:00Z"), end: at("2026-12-13T00:00:00Z") }, at("2026-12-12T23:10:00Z"))).toEqual(at("2026-12-12T23:15:00Z"));
    // Less than 15 minutes left in the window: right now.
    expect(autoPickupTime({ start: at("2026-12-12T23:00:00Z"), end: at("2026-12-12T23:12:00Z") }, at("2026-12-12T23:10:00Z"))).toEqual(at("2026-12-12T23:10:00Z"));
  });
});
