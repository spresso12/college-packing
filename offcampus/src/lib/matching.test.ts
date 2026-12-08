import { describe, expect, it } from "vitest";
import { appSplitOk, checkGroup, findMatches, groupCarSize, intersectWindows, sameDestination, sameGenderOk, type MatchableTrip } from "./matching";

// Times are written in UTC to keep the tests simple.
const t = (hhmm: string) => new Date(`2026-12-12T${hhmm}:00Z`);

let nextId = 0;
function trip(overrides: Partial<MatchableTrip> = {}): MatchableTrip {
  nextId++;
  return {
    id: `trip${nextId}`,
    userId: `user${nextId}`,
    schoolId: "stanford",
    direction: "FROM_CAMPUS",
    hotspotId: "sfo",
    placeLat: 37.6213,
    placeLng: -122.379,
    earliestDeparture: t("14:00"),
    latestDeparture: t("15:30"),
    partySize: 1,
    largeBags: 0,
    smallBags: 0,
    ...overrides,
  };
}

describe("intersectWindows (time-window overlap)", () => {
  it("returns the shared part of two windows", () => {
    const w = intersectWindows([
      { start: t("14:00"), end: t("15:30") },
      { start: t("14:30"), end: t("16:00") },
    ]);
    expect(w).toEqual({ start: t("14:30"), end: t("15:30") });
  });

  it("works for three windows", () => {
    const w = intersectWindows([
      { start: t("14:00"), end: t("16:00") },
      { start: t("14:30"), end: t("15:45") },
      { start: t("15:00"), end: t("17:00") },
    ]);
    expect(w).toEqual({ start: t("15:00"), end: t("15:45") });
  });

  it("returns null when windows don't overlap", () => {
    expect(intersectWindows([{ start: t("14:00"), end: t("15:00") }, { start: t("16:00"), end: t("17:00") }])).toBeNull();
  });

  it("returns null when windows only touch or overlap by under 15 minutes", () => {
    expect(intersectWindows([{ start: t("14:00"), end: t("15:00") }, { start: t("15:00"), end: t("16:00") }])).toBeNull();
    expect(intersectWindows([{ start: t("14:00"), end: t("15:10") }, { start: t("15:00"), end: t("16:00") }])).toBeNull();
  });

  it("accepts exactly 15 minutes of overlap", () => {
    expect(intersectWindows([{ start: t("14:00"), end: t("15:15") }, { start: t("15:00"), end: t("16:00") }])).not.toBeNull();
  });
});

describe("sameDestination", () => {
  it("matches the same hotspot", () => {
    expect(sameDestination(trip(), trip())).toBe(true);
  });

  it("matches a custom place a few blocks away", () => {
    // ~0.4 km north of SFO
    expect(sameDestination(trip(), trip({ hotspotId: null, placeLat: 37.6249 }))).toBe(true);
  });

  it("doesn't match custom places across town (1 km apart)", () => {
    expect(sameDestination(trip(), trip({ hotspotId: null, placeLat: 37.6303 }))).toBe(false);
  });

  it("doesn't match places far apart", () => {
    expect(sameDestination(trip(), trip({ hotspotId: "sjc", placeLat: 37.3639, placeLng: -121.9289 }))).toBe(false);
  });
});

describe("checkGroup", () => {
  it("accepts two compatible trips and returns the shared window", () => {
    const result = checkGroup([trip(), trip({ earliestDeparture: t("14:45"), latestDeparture: t("16:00") })]);
    expect(result).toEqual({ ok: true, window: { start: t("14:45"), end: t("15:30") } });
  });

  it("rejects opposite directions", () => {
    expect(checkGroup([trip(), trip({ direction: "TO_CAMPUS" })])).toEqual({ ok: false, reason: "different_direction" });
  });

  it("rejects different schools", () => {
    expect(checkGroup([trip(), trip({ schoolId: "berkeley" })])).toEqual({ ok: false, reason: "different_school" });
  });

  it("rejects two trips by the same person", () => {
    const a = trip();
    expect(checkGroup([a, trip({ userId: a.userId })])).toEqual({ ok: false, reason: "same_person" });
  });

  it("rejects non-overlapping times", () => {
    expect(checkGroup([trip(), trip({ earliestDeparture: t("18:00"), latestDeparture: t("19:00") })])).toEqual({
      ok: false,
      reason: "no_time_overlap",
    });
  });

  it("rejects groups over 4 people (party size)", () => {
    expect(checkGroup([trip({ partySize: 3 }), trip({ partySize: 2 })])).toEqual({ ok: false, reason: "too_many_people" });
  });

  it("accepts exactly 4 people", () => {
    expect(checkGroup([trip({ partySize: 2 }), trip({ partySize: 2 })]).ok).toBe(true);
  });

  it("rejects when combined luggage won't fit", () => {
    // 4 people, 4 large suitcases = 8 units, but a full car only takes 6
    expect(checkGroup([trip({ partySize: 2, largeBags: 2 }), trip({ partySize: 2, largeBags: 2 })])).toEqual({
      ok: false,
      reason: "too_much_luggage",
    });
  });

  it("accepts the same luggage with fewer people", () => {
    // 3 people, 4 large suitcases = 8 units; 3 passengers allow 8
    expect(checkGroup([trip({ partySize: 2, largeBags: 2 }), trip({ partySize: 1, largeBags: 2 })]).ok).toBe(true);
  });

  it("checks every pair of destinations in a bigger group", () => {
    // A–B and B–C are each ~0.44 km apart, but A–C is ~0.89 km: too far.
    const a = trip({ hotspotId: null, placeLat: 37.6213 });
    const b = trip({ hotspotId: null, placeLat: 37.6253 });
    const c = trip({ hotspotId: null, placeLat: 37.6293 });
    expect(checkGroup([a, b]).ok).toBe(true);
    expect(checkGroup([b, c]).ok).toBe(true);
    expect(checkGroup([a, b, c])).toEqual({ ok: false, reason: "different_destination" });
  });
});

describe("findMatches", () => {
  it("returns only compatible trips, longest overlap first", () => {
    const mine = trip({ earliestDeparture: t("14:00"), latestDeparture: t("16:00") });
    const short = trip({ earliestDeparture: t("15:30"), latestDeparture: t("17:00") }); // 30 min overlap
    const long = trip({ earliestDeparture: t("14:00"), latestDeparture: t("15:30") }); // 90 min overlap
    const wrongWay = trip({ direction: "TO_CAMPUS" });
    const matches = findMatches(mine, [short, wrongWay, long]);
    expect(matches.map((m) => m.trip.id)).toEqual([long.id, short.id]);
    expect(matches[0].overlapMinutes).toBe(90);
  });
});

describe("women-only rides", () => {
  it("ignores gender when nobody asked for a women-only ride", () => {
    expect(checkGroup([trip({ riderGender: "WOMAN" }), trip({ riderGender: "MAN" })]).ok).toBe(true);
    expect(checkGroup([trip(), trip()]).ok).toBe(true);
  });

  it("allows women together", () => {
    expect(checkGroup([trip({ sameGenderOnly: true, riderGender: "WOMAN" }), trip({ riderGender: "WOMAN" })]).ok).toBe(true);
  });

  it("blocks anyone who isn't a woman when someone asked for women-only", () => {
    const result = checkGroup([trip({ riderGender: "MAN" }), trip({ sameGenderOnly: true, riderGender: "WOMAN" })]);
    expect(result).toEqual({ ok: false, reason: "gender_mismatch" });
  });

  it("is only for women, never two men or two non-binary riders", () => {
    expect(sameGenderOk([{ sameGenderOnly: true, riderGender: "MAN" }, { riderGender: "MAN" }])).toBe(false);
    expect(sameGenderOk([{ sameGenderOnly: true, riderGender: "NONBINARY" }, { riderGender: "NONBINARY" }])).toBe(false);
  });

  it("blocks riders who didn't set a gender", () => {
    expect(sameGenderOk([{ sameGenderOnly: true, riderGender: "WOMAN" }, { riderGender: null }])).toBe(false);
    expect(sameGenderOk([{ sameGenderOnly: true, riderGender: null }, { riderGender: null }])).toBe(false);
  });
});

describe("Uber Split Fare only rides", () => {
  it("matches when everyone will accept Split Fare", () => {
    expect(checkGroup([trip({ appSplitOnly: true, canUberSplit: true }), trip({ canUberSplit: true })]).ok).toBe(true);
  });

  it("refuses a rider who would pay back by Venmo instead", () => {
    const result = checkGroup([trip({ appSplitOnly: true, canUberSplit: true }), trip({ canUberSplit: false })]);
    expect(result).toEqual({ ok: false, reason: "app_split_required" });
  });

  it("works whichever trip asked for it, including in a bigger pool", () => {
    expect(appSplitOk([{ canUberSplit: true }, { canUberSplit: true }, { appSplitOnly: true, canUberSplit: true }])).toBe(true);
    expect(appSplitOk([{ canUberSplit: false }, { canUberSplit: true }, { appSplitOnly: true, canUberSplit: true }])).toBe(false);
  });

  it("doesn't matter when nobody asked for it", () => {
    expect(appSplitOk([{ canUberSplit: false }, { canUberSplit: false }])).toBe(true);
  });
});

describe("We want an UberXL", () => {
  it("lets 6 people ride together when one trip asked for an XL", () => {
    expect(checkGroup([trip({ partySize: 3 }), trip({ partySize: 3 })])).toEqual({ ok: false, reason: "too_many_people" });
    expect(checkGroup([trip({ partySize: 3, wantsXl: true }), trip({ partySize: 3 })]).ok).toBe(true);
  });

  it("still stops at 6", () => {
    expect(checkGroup([trip({ partySize: 4, wantsXl: true }), trip({ partySize: 3 })])).toEqual({ ok: false, reason: "too_many_people" });
  });

  it("picks the car for a group", () => {
    expect(groupCarSize([trip(), trip()])).toBe("STANDARD");
    expect(groupCarSize([trip(), trip({ wantsXl: true })])).toBe("XL");
    expect(groupCarSize([trip()], "XL")).toBe("XL");
  });
});

describe("riders who can't pay each other", () => {
  it("won't match Uber-only with no-Uber riders who don't share an app", () => {
    const result = checkGroup([trip({ payApps: ["UBER"] }), trip({ payApps: ["LYFT", "VENMO"] })]);
    expect(result).toEqual({ ok: false, reason: "no_way_to_pay" });
  });

  it("matches when one of them shares a payment app", () => {
    expect(checkGroup([trip({ payApps: ["UBER", "VENMO"] }), trip({ payApps: ["LYFT", "VENMO"] })]).ok).toBe(true);
  });

  it("skips the check for trips saved before payment apps were copied", () => {
    expect(checkGroup([trip({ payApps: ["UBER"] }), trip()]).ok).toBe(true);
  });
});

describe("airport terminals", () => {
  it("coming back: different terminals don't match (you meet at your terminal)", () => {
    const a = trip({ direction: "TO_CAMPUS", airportTerminal: "Terminal 1" });
    const b = trip({ direction: "TO_CAMPUS", airportTerminal: "Terminal 2" });
    expect(checkGroup([a, b])).toEqual({ ok: false, reason: "different_terminal" });
  });

  it("coming back: the same terminal matches", () => {
    const a = trip({ direction: "TO_CAMPUS", airportTerminal: "Terminal 2" });
    const b = trip({ direction: "TO_CAMPUS", airportTerminal: "Terminal 2" });
    expect(checkGroup([a, b]).ok).toBe(true);
  });

  it("leaving campus: different drop-off terminals can still share a car", () => {
    const a = trip({ airportTerminal: "Terminal 1" });
    const b = trip({ airportTerminal: "International" });
    expect(checkGroup([a, b]).ok).toBe(true);
  });
});
