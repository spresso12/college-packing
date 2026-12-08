// Icons for the whole site: thin, one-color line icons from Lucide
// (https://lucide.dev), instead of emoji. They take the text color around
// them, so they match the school's colors and look the same on every phone.
//
//   <Ico as={MapPin} />                → an icon sized to the text next to it
//   <CategoryIcon category="AIRPORT" /> → the icon for a kind of destination
import type { HotspotCategory } from "@prisma/client";
import { Building2, MapPin, Plane, ShoppingBag, TrainFront, TreePalm, type LucideIcon } from "lucide-react";

/** An icon that sits inline with text, about the height of a capital letter. */
export function Ico({ as: Icon, className = "" }: { as: LucideIcon; className?: string }) {
  return <Icon aria-hidden strokeWidth={1.75} className={`inline-block size-[1.1em] shrink-0 align-[-0.2em] ${className}`} />;
}

/** Which icon each kind of destination (hotspot) gets. */
export const CATEGORY_ICONS: Record<HotspotCategory, LucideIcon> = {
  AIRPORT: Plane,
  TRANSIT: TrainFront,
  SHOPPING: ShoppingBag,
  CITY: Building2,
  BEACH: TreePalm,
  OTHER: MapPin,
};

/** The icon for a destination; a map pin for an address that isn't a hotspot. */
export function CategoryIcon({ category, className = "" }: { category?: HotspotCategory | null; className?: string }) {
  return <Ico as={category ? CATEGORY_ICONS[category] : MapPin} className={className} />;
}

/** A big icon at the top of a simple page (sign in, "thanks", empty lists). */
export function HeroIcon({ as: Icon, className = "" }: { as: LucideIcon; className?: string }) {
  return <Icon aria-hidden strokeWidth={1.5} className={`mx-auto size-12 text-brand-600 ${className}`} />;
}
