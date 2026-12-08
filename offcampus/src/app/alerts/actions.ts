"use server";
// Ride alerts (the waitlist): "Tell me when someone posts a ride to SFO on Dec 12."
// When a matching trip is posted, src/lib/trip-alerts.ts sends the notification.
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireProfile } from "@/lib/session";
import { addDays, isDateString, localDateString, zonedToUtc } from "@/lib/time";
import { haversineKm, isValidLatLng } from "@/lib/geo";
import { MAX_DISTANCE_KM } from "@/lib/geocode";

export type AlertFormState = { error?: string } | undefined;

const MAX_ACTIVE_ALERTS = 10;
const MAX_DAYS_AHEAD = 90;

export async function createRideAlert(_prev: AlertFormState, formData: FormData): Promise<AlertFormState> {
  const user = await requireProfile();
  const tz = user.school.timezone;
  const direction = String(formData.get("direction") ?? "");
  const hotspotId = String(formData.get("hotspotId") ?? "");
  const date = String(formData.get("date") ?? "");

  if (direction !== "FROM_CAMPUS" && direction !== "TO_CAMPUS") return { error: "Choose leaving or coming back." };
  const today = localDateString(new Date(), tz);
  if (!isDateString(date) || date < today || date > addDays(today, MAX_DAYS_AHEAD)) {
    return { error: `Choose a date in the next ${MAX_DAYS_AHEAD} days.` };
  }

  // Destination: a hotspot (read from the database) or a searched place.
  let place: { hotspotId: string | null; placeName: string; placeLat: number; placeLng: number };
  if (hotspotId) {
    const h = await prisma.hotspot.findFirst({ where: { id: hotspotId, schoolId: user.schoolId, isActive: true } });
    if (!h) return { error: "Pick a destination." };
    place = { hotspotId: h.id, placeName: h.name, placeLat: h.lat, placeLng: h.lng };
  } else {
    const lat = Number(formData.get("placeLat"));
    const lng = Number(formData.get("placeLng"));
    const name = String(formData.get("placeName") ?? "").trim().slice(0, 120);
    if (!name || !isValidLatLng(lat, lng)) return { error: "Pick a destination." };
    if (haversineKm({ lat: user.school.campusLat, lng: user.school.campusLng }, { lat, lng }) > MAX_DISTANCE_KM) {
      return { error: "That destination is too far from campus." };
    }
    place = { hotspotId: null, placeName: name, placeLat: lat, placeLng: lng };
  }

  const active = await prisma.waitlistRequest.count({ where: { userId: user.id, isActive: true, notifiedAt: null } });
  if (active >= MAX_ACTIVE_ALERTS) return { error: `You already have ${MAX_ACTIVE_ALERTS} ride alerts. Delete one first.` };

  const day = zonedToUtc(date, "00:00", tz); // midnight in the school's timezone
  const duplicate = await prisma.waitlistRequest.findFirst({
    where: { userId: user.id, isActive: true, notifiedAt: null, direction, date: day, placeName: place.placeName },
  });
  if (!duplicate) {
    await prisma.waitlistRequest.create({
      data: { userId: user.id, schoolId: user.schoolId, direction, date: day, ...place },
    });
  }
  redirect("/alerts?created=1");
}

export async function deleteRideAlert(formData: FormData) {
  const user = await requireProfile();
  const id = String(formData.get("alertId") ?? "");
  await prisma.waitlistRequest.updateMany({ where: { id, userId: user.id }, data: { isActive: false } });
  revalidatePath("/alerts");
}
