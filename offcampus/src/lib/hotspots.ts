import type { HotspotCategory } from "@prisma/client";
import { prisma } from "@/lib/db";

export const CATEGORY_LABELS: Record<HotspotCategory, { label: string; icon: string }> = {
  AIRPORT: { label: "Airport", icon: "✈️" },
  TRANSIT: { label: "Transit", icon: "🚆" },
  SHOPPING: { label: "Shopping", icon: "🛍️" },
  CITY: { label: "City", icon: "🏙️" },
  BEACH: { label: "Beach", icon: "🏖️" },
  OTHER: { label: "Other", icon: "📍" },
};

/** Active hotspots for a school: airports first, then by sortOrder. */
export async function listHotspots(schoolId: string) {
  const hotspots = await prisma.hotspot.findMany({
    where: { schoolId, isActive: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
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
