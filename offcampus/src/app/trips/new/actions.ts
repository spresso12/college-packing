"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireProfile } from "@/lib/session";
import { readTripForm } from "@/lib/trip-form";
import { queueNotifications } from "@/lib/notify";
import { alertsForNewTrip } from "@/lib/trip-alerts";
import { clusterTrip } from "@/lib/destinations";

export type TripFormState = { error?: string } | undefined;

// A student can have at most this many upcoming trips at once (anti-spam).
const MAX_ACTIVE_TRIPS = 10;

export async function createTrip(_prev: TripFormState, formData: FormData): Promise<TripFormState> {
  const user = await requireProfile();
  const tz = user.school.timezone;
  const result = await readTripForm(formData, user);
  if ("error" in result) return result;

  // ── Anti-spam ──
  const activeTrips = await prisma.trip.count({
    where: { userId: user.id, status: { in: ["OPEN", "POOLED"] }, latestDeparture: { gte: new Date() } },
  });
  if (activeTrips >= MAX_ACTIVE_TRIPS) {
    return { error: `You already have ${MAX_ACTIVE_TRIPS} upcoming trips. Cancel one before posting another.` };
  }

  const trip = await prisma.trip.create({
    data: { ...result.data, userId: user.id, schoolId: user.schoolId },
  });

  // After the page responds: group the destination with similar ones (for
  // suggested hotspots), then tell matching students and ride-alert holders.
  queueNotifications(async () => {
    if (!trip.hotspotId) await clusterTrip(trip.id);
    return alertsForNewTrip(trip, user, tz);
  });

  redirect(`/trips/${trip.id}?posted=1`);
}
