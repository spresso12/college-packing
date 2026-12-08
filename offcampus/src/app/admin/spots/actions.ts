"use server";
// Admin tools for campus meeting spots (/admin/spots).
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { slugify } from "@/lib/hotspots";

const SpotSchema = z.object({
  name: z.string().trim().min(2).max(80),
  meetNote: z.string().trim().max(160),
  street: z.string().trim().max(60),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  sortOrder: z.coerce.number().int().min(0).max(1000),
});

async function readForm(formData: FormData, schoolId: string) {
  const data = SpotSchema.parse({
    name: formData.get("name"),
    meetNote: formData.get("meetNote") ?? "",
    street: formData.get("street") ?? "",
    lat: formData.get("lat"),
    lng: formData.get("lng"),
    sortOrder: formData.get("sortOrder") || 100,
  });
  // "Where": on campus (empty) or at one of this school's places.
  const hotspotId = String(formData.get("hotspotId") ?? "") || null;
  if (hotspotId && !(await prisma.hotspot.findFirst({ where: { id: hotspotId, schoolId }, select: { id: true } }))) {
    throw new Error("Unknown place");
  }
  // Empty text boxes are saved as "no value".
  return { ...data, hotspotId, meetNote: data.meetNote || null, street: data.street || null };
}

export async function createSpot(formData: FormData) {
  const admin = await requireAdmin();
  const data = await readForm(formData, admin.schoolId);
  // Unique slug within this school ("wilbur", "wilbur-2", …).
  const base = slugify(data.name) || "spot";
  let slug = base;
  for (let n = 2; await prisma.campusSpot.findUnique({ where: { schoolId_slug: { schoolId: admin.schoolId, slug } } }); n++) {
    slug = `${base}-${n}`;
  }
  await prisma.campusSpot.create({ data: { ...data, slug, schoolId: admin.schoolId } });
  revalidatePath("/admin/spots");
}

export async function updateSpot(formData: FormData) {
  const admin = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const before = await prisma.campusSpot.findFirst({ where: { id, schoolId: admin.schoolId } });
  if (!before) return;
  const data = await readForm(formData, admin.schoolId);
  // Moving the pin means the old check no longer counts.
  const moved = before.lat !== data.lat || before.lng !== data.lng;
  await prisma.campusSpot.update({
    where: { id },
    data: { ...data, isActive: formData.get("isActive") === "on", ...(moved ? { checkedAt: null } : {}) },
  });
  revalidatePath("/admin/spots");
}

/** "I stood here and both Uber and Lyft let me set the pickup pin on this street." */
export async function markSpotChecked(formData: FormData) {
  const admin = await requireAdmin();
  await prisma.campusSpot.updateMany({
    where: { id: String(formData.get("id") ?? ""), schoolId: admin.schoolId },
    data: { checkedAt: formData.get("clear") === "1" ? null : new Date() },
  });
  revalidatePath("/admin/spots");
}
