// Place search ("geocoding"): turns text like "Pinnacles" into map coordinates.
//
// Provider: Photon (https://photon.komoot.io), a free search built on
// OpenStreetMap data. No API key needed. It's fair-use only, so before a big
// launch switch to a paid provider or self-host Photon (see LAUNCH_CHECKLIST.md).
// Only this file knows about Photon, so swapping providers means editing just here.

import { haversineKm, type LatLng } from "@/lib/geo";

export type PlaceResult = {
  /** What other students see on the ride board. Never a street address. */
  publicName: string;
  /** Full address. Only shown to the trip owner (and later, their pool). */
  address: string;
  lat: number;
  lng: number;
  /** Distance from campus, for sorting and display. */
  km: number;
};

// Skip results this far from campus: they're almost certainly the wrong place
// (e.g. "Pinnacles" in Australia).
export const MAX_DISTANCE_KM = 400;

// Results that cover a whole area. Two students who both typed "San Francisco"
// could be going to opposite ends of the city, so we only accept exact places
// (a store, station, park, or address) and leave these out.
export const AREA_TYPES = new Set(["country", "state", "county", "city", "district", "locality", "street"]);
// OpenStreetMap tags that also mean "a big area": any town, region or
// neighborhood (place=...), city limits, and big natural features like a bay.
// A single beach or park is fine: that's one place people can agree on.
const AREA_NATURAL = new Set(["bay", "water", "strait", "peninsula", "valley", "ridge", "mountain_range", "coastline"]);
function isArea(p: PhotonFeature["properties"]): boolean {
  if (p.type && AREA_TYPES.has(p.type)) return true;
  if (p.osm_key === "place" || p.osm_key === "highway") return true;
  if (p.osm_key === "boundary" && p.osm_value === "administrative") return true;
  return p.osm_key === "natural" && AREA_NATURAL.has(p.osm_value ?? "");
}

type PhotonFeature = {
  geometry: { coordinates: [number, number] }; // [longitude, latitude]
  properties: {
    name?: string;
    housenumber?: string;
    street?: string;
    city?: string;
    district?: string;
    locality?: string;
    county?: string;
    state?: string;
    type?: string; // "house", "street", "city", ...
    osm_key?: string; // OpenStreetMap tag, e.g. "place" in place=region
    osm_value?: string; // e.g. "region", "bay", "station"
  };
};

/** Turns one Photon result into our format. Exported for tests. */
export function toPlaceResult(feature: PhotonFeature, campus: LatLng): PlaceResult | null {
  const [lng, lat] = feature.geometry.coordinates;
  const p = feature.properties;
  if (isArea(p)) return null; // too broad to share a drop-off
  // Street addresses only: "Somewhere else" must be a real door on a street
  // (a home, or a business at one), never just a town name like "Half Moon Bay".
  if (!p.street) return null;
  const area = p.city || p.district || p.locality || p.county || "";
  const streetLine = [p.housenumber, p.street].filter(Boolean).join(" ");

  // A bare street address (no place name) could be someone's home, so on the
  // public board we only say which town it's in. Named places (shops, parks,
  // stations) are fine to show. Homes in OpenStreetMap almost never have names.
  const isPrivateAddress = !p.name && (Boolean(p.housenumber) || p.type === "house");

  let publicName: string;
  if (isPrivateAddress) {
    publicName = area ? `Address in ${area}` : "Private address";
  } else if (p.name) {
    publicName = area && area !== p.name ? `${p.name}, ${area}` : p.name;
  } else {
    publicName = area || streetLine;
  }
  if (!publicName) return null;

  const address = [p.name, streetLine, area, p.state].filter(Boolean).join(", ");
  const km = haversineKm(campus, { lat, lng });

  return { publicName: publicName.slice(0, 120), address: address.slice(0, 200), lat, lng, km };
}

export async function searchPlaces(query: string, campus: LatLng): Promise<PlaceResult[]> {
  const url = new URL("https://photon.komoot.io/api/");
  url.searchParams.set("q", query);
  url.searchParams.set("lat", String(campus.lat)); // prefer results near campus
  url.searchParams.set("lon", String(campus.lng));
  url.searchParams.set("limit", "10");
  url.searchParams.set("lang", "en");

  const res = await fetch(url, {
    headers: { "User-Agent": "OffCampus/0.1 (student ride coordination)" },
    signal: AbortSignal.timeout(5000), // give up after 5 seconds
  });
  if (!res.ok) throw new Error(`Place search failed (HTTP ${res.status})`);

  const data = (await res.json()) as { features?: PhotonFeature[] };
  const seen = new Set<string>();
  const results: PlaceResult[] = [];

  for (const feature of data.features ?? []) {
    const place = toPlaceResult(feature, campus);
    if (!place || place.km > MAX_DISTANCE_KM) continue;
    // Drop duplicates (Photon sometimes returns the same place twice).
    const key = `${place.publicName}|${place.address}`;
    if (seen.has(key)) continue;
    seen.add(key);
    results.push(place);
  }
  return results.slice(0, 6);
}
