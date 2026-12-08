import type { HotspotCategory } from "@prisma/client";
import { prisma } from "@/lib/db";

// Icons for these live in components/icons.tsx (CATEGORY_ICONS).
export const CATEGORY_LABELS: Record<HotspotCategory, { label: string }> = {
  AIRPORT: { label: "Airport" },
  TRANSIT: { label: "Transit" },
  SHOPPING: { label: "Shopping" },
  CITY: { label: "City" },
  BEACH: { label: "Beach" },
  OTHER: { label: "Other" },
};

/** Active hotspots for a school: airports first, then by sortOrder. */
export async function listHotspots(schoolId: string) {
  const hotspots = await prisma.hotspot.findMany({
    where: { schoolId, isActive: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    // The place's pickup spot for rides back to campus (the first one).
    include: {
      meetingSpots: {
        where: { isActive: true },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        take: 1,
        select: { name: true, meetNote: true, street: true },
      },
    },
  });
  // Stable sort keeps sortOrder within each group.
  return hotspots.sort((a, b) => Number(b.category === "AIRPORT") - Number(a.category === "AIRPORT"));
}

/** "Town & Country Village" -> "town-country-village" */
export function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "") // strip accents (é -> e)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}
