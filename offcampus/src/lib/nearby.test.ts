import { describe, expect, it } from "vitest";
import { haversineKm } from "./geo";
import { countdown, distanceLabel, isClose, isOnCampus, isValidLocation, milesText, minutesLeft, parseRadiusKm, parseWait, placeAt, radiusMiles, roundLocation, waitText } from "./nearby";

const campus = { lat: 37.4275, lng: -122.1697 };
const sfo = { lat: 37.6213, lng: -122.379, name: "San Francisco International Airport" };
const sjc = { lat: 37.3639, lng: -121.9289, name: "San José Mineta International Airport" };

describe("near me (live)", () => {
  it("knows when you're on campus", () => {
    expect(isOnCampus({ lat: 37.4249, lng: -122.165 }, campus)).toBe(true);
    expect(isOnCampus({ lat: 37.6155, lng: -122.39 }, campus)).toBe(false);
  });

  it("names the place you're at (the closest one), or nothing", () => {
    expect(placeAt({ lat: 37.6155, lng: -122.39 }, [sjc, sfo])?.name).toBe(sfo.name);
    expect(placeAt({ lat: 37.78, lng: -122.41 }, [sjc, sfo])).toBeNull(); // downtown SF
  });

  it("only counts students within both people's chosen distance", () => {
    const me = { lat: 37.6155, lng: -122.39 };
    const them = { lat: 37.6213, lng: -122.379 }; // about 1.2 km away
    const two = parseRadiusKm(2);
    const half = parseRadiusKm(0.5);
    expect(isClose(me, them, two, two)).toBe(true);
    expect(isClose(me, them, two, half)).toBe(false); // they only go half a mile
    expect(isClose(me, { lat: 37.78, lng: -122.41 }, parseRadiusKm(5), parseRadiusKm(5))).toBe(false); // downtown SF
  });

  it("keeps the distance slider in range, on quarter miles", () => {
    expect(radiusMiles(parseRadiusKm(5))).toBe(5);
    expect(radiusMiles(parseRadiusKm(0.5))).toBe(0.5);
    expect(radiusMiles(parseRadiusKm(1.3))).toBe(1.25);
    expect(radiusMiles(parseRadiusKm(99))).toBe(5);
    expect(radiusMiles(parseRadiusKm(0))).toBe(0.25);
    expect(radiusMiles(parseRadiusKm("abc"))).toBe(2);
  });

  it("keeps the wait slider in range, on 5 minutes", () => {
    expect(parseWait("45")).toBe(45);
    expect(parseWait(47)).toBe(45);
    expect(parseWait(600)).toBe(90);
    expect(parseWait(1)).toBe(10);
    expect(parseWait("abc")).toBe(30);
  });

  it("writes times and distances plainly", () => {
    expect(milesText(0.25)).toBe("¼ mi");
    expect(milesText(0.5)).toBe("½ mi");
    expect(milesText(1.75)).toBe("1¾ mi");
    expect(milesText(5)).toBe("5 mi");
    expect(waitText(30)).toBe("30 min");
    expect(waitText(60)).toBe("1 hour");
    expect(waitText(75)).toBe("1 hr 15 min");
  });

  it("measures distance correctly, right at the edge of your radius", () => {
    const me = { lat: 37.6155, lng: -122.39 };
    // 0.01° of latitude is 1.112 km (0.69 mi) anywhere on Earth.
    expect(haversineKm(me, { lat: 37.6255, lng: -122.39 })).toBeCloseTo(1.112, 2);
    const point9 = { lat: me.lat + (0.9 * 1.609344) / 111.195, lng: me.lng }; // 0.9 mi north
    expect(isClose(me, point9, parseRadiusKm(1), parseRadiusKm(1))).toBe(true);
    expect(isClose(me, point9, parseRadiusKm(0.75), parseRadiusKm(1))).toBe(false);
  });

  it("rounding a spot (for privacy) moves it less than 80 meters", () => {
    const worst = { lat: 37.6155, lng: -122.3895 }; // exactly halfway between steps
    expect(haversineKm(worst, roundLocation(worst))).toBeLessThan(0.08);
  });

  it("never keeps an exact spot", () => {
    expect(roundLocation({ lat: 37.615512, lng: -122.390049 })).toEqual({ lat: 37.616, lng: -122.39 });
  });

  it("shows distance roughly", () => {
    expect(distanceLabel(0.2)).toBe("very close");
    expect(distanceLabel(0.8)).toBe("about half a mile away");
    expect(distanceLabel(1.6)).toBe("about 1 mile away");
    expect(distanceLabel(2.9)).toBe("about 2 miles away");
  });

  it("counts down the wait", () => {
    const now = new Date("2026-12-10T18:00:00Z");
    expect(minutesLeft(new Date("2026-12-10T18:27:10Z"), now)).toBe(28);
    expect(minutesLeft(new Date("2026-12-10T17:59:00Z"), now)).toBe(1);
  });

  it("rejects bad locations", () => {
    expect(isValidLocation({ lat: 0, lng: 0 })).toBe(false);
    expect(isValidLocation({ lat: 91, lng: 0 })).toBe(false);
    expect(isValidLocation({ lat: "37", lng: -122 })).toBe(false);
    expect(isValidLocation({ lat: 37.6, lng: -122.4 })).toBe(true);
  });
});

describe("countdown", () => {
  it("shows minutes and seconds", () => {
    expect(countdown(29 * 60_000 + 41_000)).toBe("29:41");
    expect(countdown(5_000)).toBe("0:05");
    expect(countdown(59_999)).toBe("0:59");
  });
  it("adds hours past an hour", () => {
    expect(countdown(65 * 60_000 + 9_000)).toBe("1:05:09");
    expect(countdown(90 * 60_000)).toBe("1:30:00");
  });
  it("stops at zero", () => {
    expect(countdown(-3000)).toBe("0:00");
  });
});
