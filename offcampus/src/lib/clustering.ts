// Destination clustering.
//
// Students can type any destination ("Half Moon Bay", "HMB beach", "Half Moon
// Bay State Beach"). Places within ~500 m of each other are grouped into one
// "cluster", so we can count where students really go. When enough different
// students pick the same cluster, it becomes a suggested hotspot: a one-tap
// shortcut for everyone at that school.
//
// Everything in this file is plain math (no database), so it's easy to test.
// See clustering.test.ts.
import { haversineKm, type LatLng } from "./geo";

/** Places closer than this to a cluster's center join that cluster. */
export const CLUSTER_RADIUS_KM = 0.5;
/** A cluster becomes a suggested hotspot once this many different students went there. */
export const PROMOTE_MIN_STUDENTS = 5;

export type ClusterCenter = LatLng & { id: string; count: number };

/** The nearest cluster within CLUSTER_RADIUS_KM of a point, or null if none is close enough. */
export function findCluster<T extends ClusterCenter>(point: LatLng, clusters: T[]): T | null {
  let best: T | null = null;
  let bestKm = Infinity;
  for (const c of clusters) {
    const km = haversineKm(point, c);
    if (km <= CLUSTER_RADIUS_KM && km < bestKm) {
      best = c;
      bestKm = km;
    }
  }
  return best;
}

/**
 * Adds a point to a cluster and returns the new center: the average of all
 * its points. (Over a few hundred meters, averaging lat/lng is accurate enough.)
 */
export function addToCluster(cluster: LatLng & { count: number }, point: LatLng): LatLng & { count: number } {
  const count = cluster.count + 1;
  return {
    lat: cluster.lat + (point.lat - cluster.lat) / count,
    lng: cluster.lng + (point.lng - cluster.lng) / count,
    count,
  };
}

/**
 * The name to show for a cluster: the one students used most. Ties go to the
 * shorter name ("Half Moon Bay" beats "Half Moon Bay State Beach").
 */
export function pickLabel(names: string[]): string {
  const counts = new Map<string, { name: string; n: number }>();
  for (const raw of names) {
    const name = raw.trim();
    if (!name) continue;
    const key = name.toLowerCase();
    const entry = counts.get(key) ?? { name, n: 0 };
    entry.n++;
    counts.set(key, entry);
  }
  const sorted = [...counts.values()].sort((a, b) => b.n - a.n || a.name.length - b.name.length || a.name.localeCompare(b.name));
  return sorted[0]?.name ?? "Unnamed place";
}

/**
 * Should a cluster become a suggested hotspot?
 * Only if enough DIFFERENT students went there (one student posting ten trips
 * doesn't count ten times), it isn't promoted already, and there isn't a
 * hotspot right there already.
 */
export function shouldPromote(cluster: {
  label: string;
  distinctStudents: number;
  alreadyPromoted: boolean;
  nearestHotspotKm: number | null;
}): boolean {
  if (cluster.alreadyPromoted) return false;
  // Never turn someone's street address (shown as "Address in Palo Alto") into
  // a public shortcut: it could point to where a student lives.
  if (isPrivateAddressLabel(cluster.label)) return false;
  if (cluster.nearestHotspotKm !== null && cluster.nearestHotspotKm <= CLUSTER_RADIUS_KM) return false;
  return cluster.distinctStudents >= PROMOTE_MIN_STUDENTS;
}

/** Place-search names for street addresses look like "Address in Palo Alto" (see geocode.ts). */
export function isPrivateAddressLabel(label: string): boolean {
  return label.startsWith("Address in ") || label === "Private address";
}

/**
 * Groups a whole list of points at once (used for reports and tests).
 * Each point joins the nearest existing cluster within the radius, or starts
 * a new one. Returns clusters with the indexes of the points in each.
 */
export function clusterPoints(points: LatLng[]): (LatLng & { count: number; members: number[] })[] {
  const clusters: (ClusterCenter & { members: number[] })[] = [];
  points.forEach((point, index) => {
    const found = findCluster(point, clusters);
    if (found) {
      Object.assign(found, addToCluster(found, point));
      found.members.push(index);
    } else {
      clusters.push({ id: String(clusters.length), lat: point.lat, lng: point.lng, count: 1, members: [index] });
    }
  });
  return clusters.map(({ lat, lng, count, members }) => ({ lat, lng, count, members }));
}
