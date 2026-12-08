// Database side of destination clustering (the math is in clustering.ts).
import { prisma } from "@/lib/db";
import { haversineKm } from "@/lib/geo";
import { addToCluster, findCluster, pickLabel, shouldPromote } from "@/lib/clustering";
import { slugify } from "@/lib/hotspots";

/**
 * Puts a newly posted trip into a destination cluster, and promotes the
 * cluster to a suggested hotspot if enough students have now gone there.
 * Trips to a hotspot are skipped: they're already grouped by that hotspot.
 * Returns the new hotspot's name if one was created.
 */
export async function clusterTrip(tripId: string): Promise<string | null> {
  const trip = await prisma.trip.findUnique({
    where: { id: tripId },
    select: { id: true, schoolId: true, hotspotId: true, clusterId: true, placeName: true, placeLat: true, placeLng: true },
  });
  if (!trip || trip.hotspotId || trip.clusterId) return null;
  const point = { lat: trip.placeLat, lng: trip.placeLng };

  // Only load clusters in a small box around the place (about ±2 km).
  const box = 0.02;
  const nearby = await prisma.destinationCluster.findMany({
    where: {
      schoolId: trip.schoolId,
      lat: { gte: point.lat - box, lte: point.lat + box },
      lng: { gte: point.lng - box, lte: point.lng + box },
    },
  });
  const found = findCluster(point, nearby.map((c) => ({ ...c, count: c.requestCount })));

  let clusterId: string;
  if (found) {
    const center = addToCluster(found, point);
    await prisma.destinationCluster.update({
      where: { id: found.id },
      data: { lat: center.lat, lng: center.lng, requestCount: center.count },
    });
    clusterId = found.id;
  } else {
    const created = await prisma.destinationCluster.create({
      data: { schoolId: trip.schoolId, label: trip.placeName, lat: point.lat, lng: point.lng, requestCount: 1 },
    });
    clusterId = created.id;
  }
  await prisma.trip.update({ where: { id: trip.id }, data: { clusterId } });

  // Refresh the label (most-used name) and count the different students.
  const [trips, cluster, hotspots] = await Promise.all([
    prisma.trip.findMany({ where: { clusterId }, select: { placeName: true, userId: true }, orderBy: { createdAt: "desc" }, take: 500 }),
    prisma.destinationCluster.findUniqueOrThrow({ where: { id: clusterId } }),
    prisma.hotspot.findMany({ where: { schoolId: trip.schoolId }, select: { slug: true, lat: true, lng: true } }),
  ]);
  const label = pickLabel(trips.map((t) => t.placeName));
  if (label !== cluster.label) await prisma.destinationCluster.update({ where: { id: clusterId }, data: { label } });

  const nearestHotspotKm = hotspots.length ? Math.min(...hotspots.map((h) => haversineKm(h, cluster))) : null;
  const promote = shouldPromote({
    label,
    distinctStudents: new Set(trips.map((t) => t.userId)).size,
    alreadyPromoted: Boolean(cluster.promotedHotspotId),
    nearestHotspotKm,
  });
  if (!promote) return null;

  // Make a unique slug, e.g. "half-moon-bay" or "half-moon-bay-2".
  const taken = new Set(hotspots.map((h) => h.slug));
  const base = slugify(label) || "place";
  let slug = base;
  for (let i = 2; taken.has(slug); i++) slug = `${base}-${i}`;

  const hotspot = await prisma.hotspot.create({
    data: {
      schoolId: trip.schoolId,
      slug,
      name: label,
      category: "OTHER",
      lat: cluster.lat,
      lng: cluster.lng,
      source: "SUGGESTED",
      sortOrder: 150, // after the hand-picked hotspots
    },
  });
  await prisma.destinationCluster.update({ where: { id: clusterId }, data: { promotedHotspotId: hotspot.id } });
  return hotspot.name;
}
