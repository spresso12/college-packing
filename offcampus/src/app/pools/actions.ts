"use server";
// Pool actions: request to join, approve/decline, leave, set pickup.
//
// Every action re-checks permissions and compatibility on the server, because
// the browser can't be trusted (someone could edit the form by hand).
// Errors come back as ?error=<code> on the page; codes are explained in
// POOL_ERRORS (src/app/pools/errors.ts).
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireProfile } from "@/lib/session";
import { blockedUserIds } from "@/lib/trips";
import { canJoin, findPoolForTrip, poolInclude, recordLeaving, removeTripFromPools, syncPool } from "@/lib/pools";
import { checkGroup } from "@/lib/matching";
import { pickupTimeInWindow } from "@/lib/pickup";
import { postSystemMessage } from "@/lib/chat";
import { formatTime } from "@/lib/time";

// Anti-spam: how many join requests one student can have waiting at once.
const MAX_PENDING_REQUESTS = 5;

function fail(path: string, code: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}error=${code}`);
}

/**
 * "Request to join" with one of my trips.
 * The target is either a pool (poolId) or another student's trip (targetTripId).
 */
export async function requestToJoin(formData: FormData) {
  const user = await requireProfile();
  const myTripId = String(formData.get("myTripId") ?? "");
  const poolIdInput = String(formData.get("poolId") ?? "");
  const targetTripId = String(formData.get("targetTripId") ?? "");
  const backTo = poolIdInput ? `/pools/${poolIdInput}` : `/trips/${targetTripId}`;

  // My trip must be mine, open, and still upcoming.
  const myTrip = await prisma.trip.findFirst({
    where: { id: myTripId, userId: user.id, status: "OPEN", latestDeparture: { gte: new Date() } },
  });
  if (!myTrip) fail(backTo, "trip");

  const pending = await prisma.poolMember.count({ where: { userId: user.id, status: "REQUESTED" } });
  if (pending >= MAX_PENDING_REQUESTS) fail(backTo, "too_many");

  const blocked = await blockedUserIds(user.id);

  // Find the pool, or create one around the other student's trip.
  let poolId = poolIdInput;
  if (!poolId) {
    const target = await prisma.trip.findFirst({
      where: { id: targetTripId, schoolId: user.schoolId, status: { in: ["OPEN", "POOLED"] }, latestDeparture: { gte: new Date() } },
    });
    if (!target || target.userId === user.id || blocked.includes(target.userId)) fail(backTo, "unavailable");

    // Check the two trips fit together before creating anything.
    const pairCheck = checkGroup([target, myTrip]);
    if (!pairCheck.ok) fail(backTo, pairCheck.reason);

    const existing = await findPoolForTrip(target.id);
    if (existing) {
      poolId = existing.id;
    } else {
      const created = await prisma.pool.create({
        data: {
          schoolId: target.schoolId,
          creatorId: target.userId,
          bookerId: target.userId, // the organizer books by default; changeable in Milestone 4
          direction: target.direction,
          hotspotId: target.hotspotId,
          placeName: target.placeName,
          placeLat: target.placeLat,
          placeLng: target.placeLng,
          windowStart: target.earliestDeparture,
          windowEnd: target.latestDeparture,
          members: { create: { userId: target.userId, tripId: target.id, status: "APPROVED" } },
        },
      });
      await syncPool(prisma, created.id);
      poolId = created.id;
    }
  }

  const pool = await prisma.pool.findFirst({ where: { id: poolId, schoolId: user.schoolId }, include: poolInclude });
  if (!pool) fail(backTo, "unavailable");
  const poolPath = `/pools/${pool.id}`;

  // Nobody I've blocked (or who blocked me) can be in the pool.
  if (pool.members.some((m) => m.status === "APPROVED" && blocked.includes(m.userId))) fail(backTo, "unavailable");

  const existingMember = pool.members.find((m) => m.userId === user.id);
  if (existingMember?.status === "APPROVED" || existingMember?.status === "REQUESTED") fail(poolPath, "already");
  if (existingMember?.status === "DECLINED") fail(poolPath, "declined");

  const check = canJoin(pool, myTrip);
  if (!check.ok) fail(poolPath, check.reason);

  await prisma.poolMember.upsert({
    where: { poolId_userId: { poolId: pool.id, userId: user.id } },
    update: { status: "REQUESTED", tripId: myTrip.id, leftAt: null },
    create: { poolId: pool.id, userId: user.id, tripId: myTrip.id, status: "REQUESTED" },
  });

  redirect(`${poolPath}?requested=1`);
}

/** The organizer approves or declines a join request. */
export async function respondToRequest(formData: FormData) {
  const user = await requireProfile();
  const memberId = String(formData.get("memberId") ?? "");
  const approve = formData.get("decision") === "approve";

  const member = await prisma.poolMember.findUnique({ where: { id: memberId }, include: { trip: true } });
  if (!member) redirect("/trips");
  const pool = await prisma.pool.findFirst({ where: { id: member.poolId, schoolId: user.schoolId }, include: poolInclude });
  if (!pool) redirect("/trips");
  const poolPath = `/pools/${pool.id}`;

  // Only the organizer can respond, and only to requests still waiting.
  if (pool.creatorId !== user.id) fail(poolPath, "not_organizer");
  if (member.status !== "REQUESTED") fail(poolPath, "stale");

  if (!approve) {
    await prisma.poolMember.update({ where: { id: member.id }, data: { status: "DECLINED" } });
    redirect(poolPath);
  }

  // Re-check: things may have changed since they asked (someone else joined,
  // or they edited/cancelled their trip).
  const trip = member.trip;
  if (!trip || trip.status !== "OPEN" || trip.latestDeparture < new Date()) {
    await prisma.poolMember.update({ where: { id: member.id }, data: { status: "WITHDRAWN" } });
    fail(poolPath, "trip_gone");
  }
  const check = canJoin(pool, trip);
  if (!check.ok) fail(poolPath, check.reason);

  // All-or-nothing: either every step below happens, or none does.
  await prisma.$transaction(async (tx) => {
    await tx.poolMember.update({ where: { id: member.id }, data: { status: "APPROVED" } });
    // Their trip leaves any other pool or pending request.
    await removeTripFromPools(tx, trip.id, pool.id);
    await syncPool(tx, pool.id);
    const name = pool.members.find((m) => m.id === member.id)?.user.firstName ?? "Someone";
    await postSystemMessage(tx, pool.id, member.userId, `${name} joined the pool`);
  });

  redirect(`${poolPath}?approved=1`);
}

/** Leave a pool (or withdraw a request). The pool updates for everyone else. */
export async function leavePool(formData: FormData) {
  const user = await requireProfile();
  const poolId = String(formData.get("poolId") ?? "");

  const member = await prisma.poolMember.findUnique({ where: { poolId_userId: { poolId, userId: user.id } } });
  if (!member || (member.status !== "APPROVED" && member.status !== "REQUESTED")) redirect(`/pools/${poolId}`);

  let late = false;
  await prisma.$transaction(async (tx) => {
    if (member.status === "REQUESTED") {
      await tx.poolMember.update({ where: { id: member.id }, data: { status: "WITHDRAWN" } });
      return;
    }
    // Free 3+ hours before departure; a late cancel lowers reliability.
    late = (await recordLeaving(tx, poolId, user.id)) === "LATE_CANCEL";
    await tx.poolMember.update({ where: { id: member.id }, data: { status: "LEFT", leftAt: new Date() } });
    await postSystemMessage(tx, poolId, user.id, `${user.firstName ?? "Someone"} left the pool`);
    // My trip goes back on the board so I can find another ride.
    if (member.tripId) {
      await tx.trip.updateMany({
        where: { id: member.tripId, status: "POOLED", latestDeparture: { gte: new Date() } },
        data: { status: "OPEN" },
      });
    }
    await syncPool(tx, poolId);
  });

  const flag = member.status === "REQUESTED" ? "withdrawn=1" : late ? "left=late" : "left=1";
  redirect(member.tripId ? `/trips/${member.tripId}?${flag}` : "/trips");
}

/**
 * The organizer sets where and when the car picks everyone up.
 * Only approved members of the pool ever see this.
 */
export async function setPickup(formData: FormData) {
  const user = await requireProfile();
  const poolId = String(formData.get("poolId") ?? "");
  const spot = String(formData.get("spot") ?? "");
  const spotOther = String(formData.get("spotOther") ?? "").trim();
  const time = String(formData.get("time") ?? "");
  const note = String(formData.get("note") ?? "").trim();

  const pool = await prisma.pool.findFirst({
    where: { id: poolId, schoolId: user.schoolId, status: { in: ["OPEN", "FULL", "BOOKED"] } },
    include: { hotspot: { select: { name: true, terminals: true, lat: true, lng: true } } },
  });
  if (!pool) redirect("/trips");
  const poolPath = `/pools/${pool.id}`;
  if (pool.creatorId !== user.id) fail(poolPath, "not_organizer");
  if (spotOther.length > 80 || note.length > 80) fail(poolPath, "pickup_note");

  // Work out the spot's name and map point from what was picked.
  // Coordinates come from the database, never from the browser.
  let pickup: { pickupSpot: string; pickupLat: number | null; pickupLng: number | null };
  if (spot.startsWith("campus:") && pool.direction === "FROM_CAMPUS") {
    const campusSpot = await prisma.campusSpot.findFirst({
      where: { id: spot.slice("campus:".length), schoolId: user.schoolId, isActive: true },
    });
    if (!campusSpot) fail(poolPath, "pickup_spot");
    pickup = { pickupSpot: campusSpot.name, pickupLat: campusSpot.lat, pickupLng: campusSpot.lng };
  } else if (spot.startsWith("terminal:") && pool.direction === "TO_CAMPUS") {
    const terminal = spot.slice("terminal:".length);
    if (!pool.hotspot?.terminals.includes(terminal)) fail(poolPath, "pickup_spot");
    pickup = { pickupSpot: `${pool.hotspot.name}, ${terminal} arrivals`, pickupLat: pool.hotspot.lat, pickupLng: pool.hotspot.lng };
  } else if (spot === "place" && pool.direction === "TO_CAMPUS") {
    pickup = { pickupSpot: pool.placeName, pickupLat: pool.placeLat, pickupLng: pool.placeLng };
  } else if (spot === "other" && spotOther) {
    pickup = { pickupSpot: spotOther, pickupLat: null, pickupLng: null };
  } else {
    fail(poolPath, "pickup_spot");
  }

  // The time is optional, but if given it must be inside the shared window.
  let pickupTime: Date | null = null;
  if (time) {
    pickupTime = pickupTimeInWindow(time, { start: pool.windowStart, end: pool.windowEnd }, user.school.timezone);
    if (!pickupTime) fail(poolPath, "pickup_time");
  }

  await prisma.$transaction(async (tx) => {
    await tx.pool.update({
      where: { id: pool.id },
      data: { ...pickup, pickupTime, pickupNote: note || null },
    });
    const when = pickupTime ? ` at ${formatTime(pickupTime, user.school.timezone)}` : "";
    await postSystemMessage(tx, pool.id, user.id, `${user.firstName ?? "The organizer"} set the pickup: ${pickup.pickupSpot}${when}`);
  });
  redirect(`${poolPath}?pickup=1`);
}
