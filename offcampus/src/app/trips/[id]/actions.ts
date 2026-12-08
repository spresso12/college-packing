"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireProfile } from "@/lib/session";

/**
 * Cancels one of your own open trips.
 * (Trips in a pool follow the cancellation rules added in Milestone 5.)
 */
export async function cancelTrip(formData: FormData) {
  const user = await requireProfile();
  const id = String(formData.get("tripId") ?? "");

  // The `userId` filter makes sure you can only cancel your own trip.
  await prisma.trip.updateMany({
    where: { id, userId: user.id, status: "OPEN" },
    data: { status: "CANCELLED", cancelledAt: new Date() },
  });
  redirect("/trips?cancelled=1");
}
