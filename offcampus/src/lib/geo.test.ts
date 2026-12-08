import { describe, expect, it } from "vitest";
import { haversineKm, isValidLatLng } from "./geo";

const SFO = { lat: 37.6213, lng: -122.379 };
const SJC = { lat: 37.3639, lng: -121.9289 };

describe("haversineKm", () => {
  it("is zero for the same point", () => {
    expect(haversineKm(SFO, SFO)).toBe(0);
  });

  it("measures SFO to SJC as roughly 49 km", () => {
    const km = haversineKm(SFO, SJC);
    expect(km).toBeGreaterThan(45);
    expect(km).toBeLessThan(52);
  });

  it("is the same in both directions", () => {
    expect(haversineKm(SFO, SJC)).toBeCloseTo(haversineKm(SJC, SFO), 9);
  });

  it("measures ~500 m for a small offset", () => {
    // 0.0045° of latitude is about 500 m.
    const km = haversineKm(SFO, { lat: SFO.lat + 0.0045, lng: SFO.lng });
    expect(km).toBeGreaterThan(0.48);
    expect(km).toBeLessThan(0.52);
  });
});

describe("isValidLatLng", () => {
  it("rejects out-of-range or non-numbers", () => {
    expect(isValidLatLng(37.4, -122.1)).toBe(true);
    expect(isValidLatLng(91, 0)).toBe(false);
    expect(isValidLatLng(0, 181)).toBe(false);
    expect(isValidLatLng(NaN, 0)).toBe(false);
  });
});
