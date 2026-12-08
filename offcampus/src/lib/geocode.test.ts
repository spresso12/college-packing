import { describe, expect, it } from "vitest";
import { toPlaceResult } from "./geocode";

const campus = { lat: 37.4268, lng: -122.1701 };
const feature = (properties: Record<string, string>, lat = 37.44, lng = -122.16) => ({
  geometry: { coordinates: [lng, lat] as [number, number] },
  properties,
});

describe("toPlaceResult", () => {
  it("shows a named business with its town (even though Photon calls it a 'house')", () => {
    const r = toPlaceResult(feature({ name: "Philz Coffee", street: "Forest Ave", housenumber: "101", city: "Palo Alto", type: "house" }), campus);
    expect(r?.publicName).toBe("Philz Coffee, Palo Alto");
    expect(r?.address).toBe("Philz Coffee, 101 Forest Ave, Palo Alto");
  });

  it("uses the place name for points of interest", () => {
    const r = toPlaceResult(feature({ name: "Pinnacles National Park", county: "San Benito County", type: "other" }), campus);
    expect(r?.publicName).toBe("Pinnacles National Park, San Benito County");
  });

  it("never puts a home address in the public name", () => {
    const r = toPlaceResult(feature({ housenumber: "742", street: "Evergreen Terrace", city: "Menlo Park" }), campus);
    expect(r?.publicName).toBe("Address in Menlo Park");
    expect(r?.publicName).not.toContain("742");
    expect(r?.address).toContain("742 Evergreen Terrace");
  });

  it("doesn't repeat the town when the place is the town", () => {
    const r = toPlaceResult(feature({ name: "Half Moon Bay", city: "Half Moon Bay", type: "city" }), campus);
    expect(r?.publicName).toBe("Half Moon Bay");
  });

  it("reports distance from campus", () => {
    const r = toPlaceResult(feature({ name: "Somewhere", type: "other" }, 37.4268, -122.1701), campus);
    expect(r?.km).toBe(0);
  });
});
