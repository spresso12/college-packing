"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { slugify } from "@/lib/hotspots";

const HotspotSchema = z.object({
  name: z.string().trim().min(2).max(80),
  category: z.enum(["AIRPORT", "TRANSIT", "SHOPPING", "CITY", "BEACH", "OTHER"]),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  sortOrder: z.coerce.number().int().min(0).max(1000),
  // Checkboxes send "on" when ticked and nothing when not.
  servedByShuttle: z.string().optional().transform((v) => v === "on"),
  isActive: z.string().optional().transform((v) => v === "on"),
});

function readForm(formData: FormData) {
  return HotspotSchema.parse({
    name: formData.get("name"),
    category: formData.get("category"),
    lat: formData.get("lat"),
    lng: formData.get("lng"),
    sortOrder: formData.get("sortOrder") || 100,
    servedByShuttle: formData.get("servedByShuttle") ?? undefined,
    isActive: formData.get("isActive") ?? undefined,
  });
}

export async function createHotspot(formData: FormData) {
  const admin = await requireAdmin();
  const data = readForm(formData);

  // Make the slug unique within this school ("sfo", "sfo-2", …).
  const base = slugify(data.name) || "place";
  let slug = base;
  for (let n = 2; await prisma.hotspot.findUnique({ where: { schoolId_slug: { schoolId: admin.schoolId, slug } } }); n++) {
    slug = `${base}-${n}`;
  }

  await prisma.hotspot.create({
    data: { ...data, isActive: true, slug, schoolId: admin.schoolId, source: "ADMIN" },
  });
  revalidatePath("/admin/hotspots");
}

export async function updateHotspot(formData: FormData) {
  const admin = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const data = readForm(formData);

  // `updateMany` with schoolId in the filter means an admin can only edit
  // their own school's hotspots, even if someone tampers with the form.
  await prisma.hotspot.updateMany({ where: { id, schoolId: admin.schoolId }, data });
  revalidatePath("/admin/hotspots");
}
