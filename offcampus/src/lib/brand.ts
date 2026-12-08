// The app's colors. Each school can have its own (prisma/schools.ts →
// brandColor); everything else is mixed from it in globals.css.

/** Stanford cardinal red: the color OffCampus launches with. */
export const DEFAULT_BRAND = "#8C1515";

/** The school's brand color, or the default if it's missing or not a valid hex. */
export function brandColorOf(school: { brandColor: string | null } | null | undefined): string {
  const color = school?.brandColor?.trim();
  return color && /^#[0-9a-fA-F]{6}$/.test(color) ? color : DEFAULT_BRAND;
}
