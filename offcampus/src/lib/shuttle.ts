// The school's free campus shuttle (Stanford: the Marguerite), from
// School.settings.shuttle = { name, url }. Used to link "A free campus
// shuttle goes here" to the shuttle's routes and schedule.
import type { Prisma } from "@prisma/client";

export type Shuttle = { name: string; url: string };

/** The shuttle, or null if the school has none set (or it looks wrong). */
export function shuttleOf(school: { settings: Prisma.JsonValue | null }): Shuttle | null {
  const s = school.settings;
  if (!s || typeof s !== "object" || Array.isArray(s)) return null;
  const shuttle = (s as Record<string, unknown>).shuttle;
  if (!shuttle || typeof shuttle !== "object") return null;
  const { name, url } = shuttle as Record<string, unknown>;
  // Only ever link to a real https page.
  if (typeof name !== "string" || typeof url !== "string" || !url.startsWith("https://")) return null;
  return { name, url };
}
