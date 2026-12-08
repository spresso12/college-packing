"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireProfile } from "@/lib/session";
import { removeTripFromPools } from "@/lib/pools";

/**
 * Cancels one of your own trips. If it's in a pool, you leave the pool (a
 * late cancel if it's less than 3 hours before departure) and any join
 * requests it made are withdrawn.
 */
export async function cancelTrip(formData: FormData) {
  const user = await requireProfile();
  const id = String(formData.get("tripId") ?? "");

  // The `userId` filter makes sure you can only cancel your own trip.
  const trip = await prisma.trip.findFirst({ where: { id, userId: user.id, status: { in: ["OPEN", "POOLED"] } } });
  if (!trip) redirect("/trips");

  await prisma.$transaction(async (tx) => {
    await tx.trip.update({ where: { id: trip.id }, data: { status: "CANCELLED", cancelledAt: new Date() } });
    await removeTripFromPools(tx, trip.id, undefined, true);
  });
  redirect("/trips?cancelled=1");
}
