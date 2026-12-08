import { describe, expect, it } from "vitest";
import { distanceLabel, isValidLocation, nearbyKm } from "./nearby";

const campus = { lat: 37.4275, lng: -122.1697 };
const sfo = { lat: 37.6213, lng: -122.379 };
const now = new Date("2026-12-10T18:00:00Z");
const at = (h: number) => new Date(now.getTime() + h * 3600_000);

const backFromSfo = { direction: "TO_CAMPUS" as const, placeLat: sfo.lat, placeLng: sfo.lng, start: at(1), end: at(2) };
const leavingCampus = { direction: "FROM_CAMPUS" as const, placeLat: sfo.lat, placeLng: sfo.lng, start: at(1), end: at(2) };

describe("students near you", () => {
  it("at SFO, finds students heading back to campus", () => {
    const meAtSfo = { lat: 37.6155, lng: -122.39 };
    expect(nearbyKm(backFromSfo, meAtSfo, campus, now)).not.toBeNull();
    expect(nearbyKm(leavingCampus, meAtSfo, campus, now)).toBeNull(); // starts on campus, far away
  });

  it("on campus, finds students about to leave campus", () => {
    const meOnCampus = { lat: 37.4249, lng: -122.165 };
    expect(nearbyKm(leavingCampus, meOnCampus, campus, now)).not.toBeNull();
    expect(nearbyKm(backFromSfo, meOnCampus, campus, now)).toBeNull();
  });

  it("only shows rides leaving in the next 6 hours", () => {
    const meAtSfo = { lat: 37.6155, lng: -122.39 };
    expect(nearbyKm({ ...backFromSfo, start: at(7), end: at(8) }, meAtSfo, campus, now)).toBeNull();
    expect(nearbyKm({ ...backFromSfo, start: at(-3), end: at(-1) }, meAtSfo, campus, now)).toBeNull();
    expect(nearbyKm({ ...backFromSfo, start: at(-1), end: at(0.25) }, meAtSfo, campus, now)).not.toBeNull();
  });

  it("rejects made-up locations", () => {
    expect(isValidLocation({ lat: 0, lng: 0 })).toBe(false);
    expect(isValidLocation({ lat: 120, lng: 10 })).toBe(false);
    expect(isValidLocation({ lat: "37", lng: -122 })).toBe(false);
    expect(isValidLocation(sfo)).toBe(true);
  });

  it("says distance in miles", () => {
    expect(distanceLabel(0.05)).toBe("right here");
    expect(distanceLabel(0.8)).toBe("0.5 mi away");
    expect(distanceLabel(3.2)).toBe("2 mi away");
  });
});
