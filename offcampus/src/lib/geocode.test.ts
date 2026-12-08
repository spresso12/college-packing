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

  it("leaves out places with no street address (a town, a park)", () => {
    expect(toPlaceResult(feature({ name: "Pinnacles National Park", county: "San Benito County", type: "other" }), campus)).toBeNull();
    expect(toPlaceResult(feature({ name: "Half Moon Bay", city: "Half Moon Bay", type: "other" }), campus)).toBeNull();
  });

  it("never puts a home address in the public name", () => {
    const r = toPlaceResult(feature({ housenumber: "742", street: "Evergreen Terrace", city: "Menlo Park" }), campus);
    expect(r?.publicName).toBe("Address in Menlo Park");
    expect(r?.publicName).not.toContain("742");
    expect(r?.address).toContain("742 Evergreen Terrace");
  });

  it("leaves out whole cities and streets (too broad to share a drop-off)", () => {
    expect(toPlaceResult(feature({ name: "Half Moon Bay", city: "Half Moon Bay", type: "city" }), campus)).toBeNull();
    expect(toPlaceResult(feature({ name: "University Avenue", city: "Palo Alto", type: "street" }), campus)).toBeNull();
    expect(toPlaceResult(feature({ name: "San Francisco Bay Area", type: "other", osm_key: "place", osm_value: "region" }), campus)).toBeNull();
    expect(toPlaceResult(feature({ name: "San Francisco Bay", type: "other", osm_key: "natural", osm_value: "bay" }), campus)).toBeNull();
  });

  it("keeps a place that has a street address", () => {
    const r = toPlaceResult(feature({ name: "Santa Cruz Beach Boardwalk", street: "Beach Street", housenumber: "400", city: "Santa Cruz", type: "house", osm_key: "tourism", osm_value: "theme_park" }), campus);
    expect(r?.publicName).toBe("Santa Cruz Beach Boardwalk, Santa Cruz");
  });

  it("doesn't repeat the town when the place has the town's name", () => {
    const r = toPlaceResult(feature({ name: "Half Moon Bay", street: "Main St", housenumber: "1", city: "Half Moon Bay", type: "house" }), campus);
    expect(r?.publicName).toBe("Half Moon Bay");
  });

  it("reports distance from campus", () => {
    const r = toPlaceResult(feature({ name: "Somewhere", street: "Serra St", type: "other" }, 37.4268, -122.1701), campus);
    expect(r?.km).toBe(0);
  });
});
