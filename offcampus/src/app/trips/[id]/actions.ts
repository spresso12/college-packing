"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireProfile } from "@/lib/session";
import type { Trip } from "@prisma/client";
import { ACTIVE_POOL_STATUSES, approvedTrips, hasLeft, leftRideEmail, poolInclude, removeTripFromPools, syncPool } from "@/lib/pools";
import { formatDayLabel, formatTime } from "@/lib/time";
import { forMembers, queueNotifications } from "@/lib/notify";
import { readTripForm } from "@/lib/trip-form";
import { checkGroup } from "@/lib/matching";
import { postSystemMessage } from "@/lib/chat";
import { alertsForNewTrip } from "@/lib/trip-alerts";
import { POOL_ERRORS } from "@/app/pools/errors";
import type { TripFormState } from "@/app/trips/new/actions";

/**
 * Cancels one of your own trips. If it's in a pool, you leave the pool (the
 * riders still in it can say if it was last-minute) and any join requests it
 * made are withdrawn.
 */
export async function cancelTrip(formData: FormData) {
  const user = await requireProfile();
  const id = String(formData.get("tripId") ?? "");

  // The `userId` filter makes sure you can only cancel your own trip.
  const trip = await prisma.trip.findFirst({ where: { id, userId: user.id, status: { in: ["OPEN", "POOLED"] } } });
  if (!trip) redirect("/trips");

  // The pool this trip is riding in (if any), so we can tell the others.
  const membership = await prisma.poolMember.findFirst({
    where: { tripId: trip.id, status: "APPROVED", pool: { status: { in: [...ACTIVE_POOL_STATUSES] } } },
    include: {
      pool: {
        select: {
          id: true,
          placeName: true,
          pickupTime: true,
          windowStart: true,
          windowEnd: true,
          pickupSpot: true,
          members: { where: { status: "APPROVED" }, select: { userId: true } },
        },
      },
    },
  });
  // Riding with others: you can't cancel the ride for everyone, only leave it
  // (on the ride page, where you pick why). Alone, you can cancel.
  if (membership && membership.pool.members.length >= 2) redirect(`/pools/${membership.pool.id}#leave`);

  await prisma.$transaction(async (tx) => {
    await tx.trip.update({ where: { id: trip.id }, data: { status: "CANCELLED", cancelledAt: new Date() } });
    await removeTripFromPools(tx, trip.id);
  });

  if (membership) {
    const pool = membership.pool;
    const tz = user.school.timezone;
    const leavesAt = pool.pickupTime ?? pool.windowStart;
    queueNotifications(
      forMembers(pool.members.map((m) => m.userId), user.id, {
        type: "POOL_UPDATED",
        ...leftRideEmail({
          name: user.firstName ?? "A rider",
          leaverId: user.id,
          poolId: pool.id,
          placeName: pool.placeName,
          when: `${formatDayLabel(leavesAt, tz)} · ${formatTime(leavesAt, tz)}`,
          time: formatTime(leavesAt, tz),
          spot: pool.pickupSpot,
          why: "They cancelled their trip.",
          ridersLeft: pool.members.length - 1, // they're still counted here
          canRate: true,
        }),
      }),
    );
  }
  redirect("/trips?cancelled=1");
}

/**
 * Saves changes to one of your own upcoming trips.
 *
 * Not in a pool yet: anything can change.
 * In a pool with others: the change has to still fit the group (times overlap,
 * everyone fits in the car...). Where you're going can't change: leave the
 * pool first. Once the ride is booked, the trip is locked.
 */
export async function updateTrip(_prev: TripFormState, formData: FormData): Promise<TripFormState> {
  const user = await requireProfile();
  const id = String(formData.get("tripId") ?? "");
  // The `userId` filter makes sure you can only edit your own trip.
  const trip = await prisma.trip.findFirst({
    where: { id, userId: user.id, status: { in: ["OPEN", "POOLED"] }, latestDeparture: { gte: new Date() } },
  });
  if (!trip) return { error: "This trip can't be edited any more." };

  const result = await readTripForm(formData, user);
  if ("error" in result) return result;
  const updated = { ...trip, ...result.data } as Trip; // the trip as it would be after saving

  // The pool this trip rides in, if any.
  const membership = await prisma.poolMember.findFirst({
    where: { tripId: trip.id, status: "APPROVED", pool: { status: { in: [...ACTIVE_POOL_STATUSES] } } },
    include: { pool: { include: poolInclude } },
  });
  const pool = membership?.pool ?? null;
  const others = pool ? approvedTrips(pool).filter((t) => t.id !== trip.id) : [];

  if (pool && others.length > 0) {
    if (hasLeft(pool)) return { error: "Your ride has already left, so this trip can't change." };
    if (pool.status === "BOOKED") {
      return { error: "Your ride is already booked, so this trip can't change. Message your pool instead." };
    }
    const samePlace =
      updated.direction === trip.direction &&
      updated.hotspotId === trip.hotspotId &&
      (trip.hotspotId !== null || (updated.placeLat === trip.placeLat && updated.placeLng === trip.placeLng));
    if (!samePlace) {
      return { error: "You're in a pool, so you can't change where you're going. Leave the pool first, then edit your trip." };
    }
    const check = checkGroup([...others, updated], pool.carSize);
    if (!check.ok) {
      return { error: `That change doesn't fit your pool: ${POOL_ERRORS[check.reason] ?? "it no longer matches"}` };
    }
  }

  // What changed, in words, for the pool chat ("times, luggage").
  const changes = [
    (updated.earliestDeparture.getTime() !== trip.earliestDeparture.getTime() ||
      updated.latestDeparture.getTime() !== trip.latestDeparture.getTime()) && "times",
    updated.partySize !== trip.partySize && "group size",
    (updated.largeBags !== trip.largeBags || updated.smallBags !== trip.smallBags) && "luggage",
    (updated.campusSpotId !== trip.campusSpotId || updated.campusSpotNote !== trip.campusSpotNote) && "meeting spot pick",
    updated.airportTerminal !== trip.airportTerminal && "terminal",
    (updated.sameGenderOnly !== trip.sameGenderOnly || updated.appSplitOnly !== trip.appSplitOnly || updated.wantsXl !== trip.wantsXl) && "ride preferences",
  ].filter((c): c is string => Boolean(c));
  const placeChanged = updated.hotspotId !== trip.hotspotId || updated.placeLat !== trip.placeLat || updated.placeLng !== trip.placeLng;

  // Alone in a pool and now going somewhere else? That pool is for the old
  // place, so the trip leaves it (free: nobody else was riding).
  const leavesSoloPool = Boolean(pool && others.length === 0 && placeChanged);

  await prisma.$transaction(async (tx) => {
    await tx.trip.update({ where: { id: trip.id }, data: result.data });
    if (leavesSoloPool) {
      await removeTripFromPools(tx, trip.id);
      return;
    }
    // Only things that affect the group re-shape the pool (shared window,
    // cost, meeting spot). Fixing a typo in the notes doesn't.
    if (pool && changes.length > 0) {
      await syncPool(tx, pool.id);
      if (others.length > 0) {
        await postSystemMessage(tx, pool.id, user.id, `${user.firstName ?? "A rider"} updated their trip: ${changes.join(", ")}`);
      }
    }
  });

  if (pool && others.length > 0 && changes.length > 0) {
    queueNotifications(
      forMembers(others.map((t) => t.userId), user.id, {
        type: "POOL_UPDATED",
        title: `${user.firstName ?? "A rider"} changed their trip to ${pool.placeName}`,
        body: `They updated their ${changes.join(", ")}. Check the pool.`,
        url: `/pools/${pool.id}`,
      }),
    );
  } else if ((!pool || leavesSoloPool) && (placeChanged || changes.includes("times"))) {
    // Not in a pool: new times or a new place may match new people.
    queueNotifications(() => alertsForNewTrip(updated, user, user.school.timezone));
  }

  redirect(`/trips/${trip.id}?edited=1`);
}
