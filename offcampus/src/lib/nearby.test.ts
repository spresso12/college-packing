import { describe, expect, it } from "vitest";
import { distanceLabel, isClose, isOnCampus, isValidLocation, minutesLeft, parseRadiusKm, parseWait, placeAt, radiusMiles, roundLocation } from "./nearby";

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

  it("only allows the radius choices", () => {
    expect(radiusMiles(parseRadiusKm(5))).toBe(5);
    expect(radiusMiles(parseRadiusKm(0.5))).toBe(0.5);
    expect(radiusMiles(parseRadiusKm(99))).toBe(2);
  });

  it("only allows the wait choices", () => {
    expect(parseWait("45")).toBe(45);
    expect(parseWait(60)).toBe(60);
    expect(parseWait(600)).toBe(30);
    expect(parseWait("abc")).toBe(30);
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
