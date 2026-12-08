import { describe, expect, it } from "vitest";
import { addToCluster, clusterPoints, findCluster, pickLabel, shouldPromote, PROMOTE_MIN_STUDENTS } from "./clustering";
import { haversineKm } from "./geo";

// Half Moon Bay. 0.001° of latitude is about 111 m.
const HMB = { lat: 37.4636, lng: -122.4286 };
const north = (meters: number) => ({ lat: HMB.lat + meters / 111_000, lng: HMB.lng });

describe("findCluster", () => {
  const clusters = [
    { id: "hmb", ...HMB, count: 3 },
    { id: "far", lat: 36.9741, lng: -122.0308, count: 1 }, // Santa Cruz
  ];

  it("joins a cluster within 500 m", () => {
    expect(findCluster(north(300), clusters)?.id).toBe("hmb");
    expect(findCluster(north(490), clusters)?.id).toBe("hmb");
  });

  it("starts a new cluster beyond 500 m", () => {
    expect(findCluster(north(600), clusters)).toBeNull();
  });

  it("picks the nearest when two clusters are close", () => {
    const two = [
      { id: "a", ...HMB, count: 1 },
      { id: "b", ...north(600), count: 1 },
    ];
    expect(findCluster(north(400), two)?.id).toBe("b"); // 200 m from b, 400 m from a
    expect(findCluster(north(100), two)?.id).toBe("a");
  });

  it("handles no clusters", () => {
    expect(findCluster(HMB, [])).toBeNull();
  });
});

describe("addToCluster", () => {
  it("moves the center to the average of all points", () => {
    const one = { ...HMB, count: 1 };
    const two = addToCluster(one, north(200));
    expect(two.count).toBe(2);
    expect(haversineKm(two, north(100))).toBeLessThan(0.001); // halfway
    const three = addToCluster(two, north(400));
    expect(haversineKm(three, north(200))).toBeLessThan(0.001); // (0 + 200 + 400) / 3
  });
});

describe("pickLabel", () => {
  it("uses the most common name, ignoring case and spaces", () => {
    expect(pickLabel(["HMB beach", "Half Moon Bay", "half moon bay ", "Half Moon Bay State Beach"])).toBe("Half Moon Bay");
  });

  it("breaks ties with the shorter name", () => {
    expect(pickLabel(["Half Moon Bay State Beach", "Half Moon Bay"])).toBe("Half Moon Bay");
  });

  it("has a fallback for empty input", () => {
    expect(pickLabel(["", "  "])).toBe("Unnamed place");
  });
});

describe("shouldPromote", () => {
  const base = { label: "Half Moon Bay", distinctStudents: PROMOTE_MIN_STUDENTS, alreadyPromoted: false, nearestHotspotKm: 5 };

  it("promotes once enough different students went there", () => {
    expect(shouldPromote(base)).toBe(true);
    expect(shouldPromote({ ...base, distinctStudents: PROMOTE_MIN_STUDENTS - 1 })).toBe(false);
  });

  it("doesn't promote twice", () => {
    expect(shouldPromote({ ...base, alreadyPromoted: true })).toBe(false);
  });

  it("never promotes a street address", () => {
    expect(shouldPromote({ ...base, label: "Address in Palo Alto" })).toBe(false);
    expect(shouldPromote({ ...base, label: "Private address" })).toBe(false);
  });

  it("doesn't promote right next to an existing hotspot", () => {
    expect(shouldPromote({ ...base, nearestHotspotKm: 0.3 })).toBe(false);
    expect(shouldPromote({ ...base, nearestHotspotKm: null })).toBe(true);
  });
});

describe("clusterPoints", () => {
  it("groups nearby points and separates far ones", () => {
    const santaCruz = { lat: 36.9741, lng: -122.0308 };
    const result = clusterPoints([HMB, north(200), santaCruz, north(350), { lat: santaCruz.lat + 0.001, lng: santaCruz.lng }]);
    expect(result).toHaveLength(2);
    expect(result[0].members).toEqual([0, 1, 3]);
    expect(result[1].members).toEqual([2, 4]);
    expect(result[0].count).toBe(3);
  });

  it("chains along a road don't merge into one giant cluster", () => {
    // Points every 400 m in a line: the moving center keeps the first cluster
    // compact, so a 3 km line ends up as several clusters, not one.
    const line = Array.from({ length: 8 }, (_, i) => north(i * 400));
    expect(clusterPoints(line).length).toBeGreaterThan(2);
  });
});
