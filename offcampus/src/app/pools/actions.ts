"use server";
// Pool actions: request to join, approve/decline, leave, set pickup.
//
// Every action re-checks permissions and compatibility on the server, because
// the browser can't be trusted (someone could edit the form by hand).
// Errors come back as ?error=<code> on the page; codes are explained in
// POOL_ERRORS (src/app/pools/errors.ts).
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { Trip } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireProfile } from "@/lib/session";
import { blockedUserIds } from "@/lib/trips";
import { ACTIVE_POOL_STATUSES, approvedTrips, canJoin, findPoolForTrip, hasLeft, LEAVE_REASONS, leaveReason, leftRideEmail, overlappingRide, poolInclude, removeTripFromPools, syncPool } from "@/lib/pools";
import { checkGroup, intersectWindows, windowOf } from "@/lib/matching";
import { autoPickupTime, pickupTimeInWindow } from "@/lib/pickup";
import { postSystemMessage } from "@/lib/chat";
import { completeFinishedPools } from "@/lib/rides";
import { applyAutoMeetingSpot, campusMeetingSpots, placeMeetingSpots } from "@/lib/meeting-spots";
import { airportMeetSpot, MEET_THEN_CALL, meetingSpotMessage, spotNote } from "@/lib/meetup";
import { formatDayLabel, formatTime, formatWindow } from "@/lib/time";
import { forMembers, queueNotifications } from "@/lib/notify";
import { MAX_PARTY } from "@/lib/vehicle";
import { REQUEST_NOTE_MAX } from "@/components/RequestNoteField";

// Anti-spam: how many join requests one student can have waiting at once.
const MAX_PENDING_REQUESTS = 5;

function fail(path: string, code: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}error=${code}`);
}


/**
 * Done: refresh the pool page in place. No redirect, so the page doesn't jump
 * back to the top and you stay where you clicked Save.
 */
function stay(poolId: string): void {
  revalidatePath(`/pools/${poolId}`);
}

/**
 * "Request to join" someone else's ride.
 * The target is either a pool (poolId) or another student's trip (targetTripId).
 *
 * Two ways in:
 *   - with one of my posted trips (myTripId), or
 *   - straight away, without posting anything (no myTripId). Then we make a
 *     hidden trip for me that copies the ride's destination and shared time
 *     window (Trip.listed = false), so pools, the cost split and safety
 *     features work exactly the same for every rider.
 */
export async function requestToJoin(formData: FormData) {
  const user = await requireProfile();
  // First close any ride that has already left (so a lone rider left behind
  // can be joined as a normal trip, not through their old ride).
  await completeFinishedPools(user.schoolId);
  const myTripId = String(formData.get("myTripId") ?? "");
  const poolIdInput = String(formData.get("poolId") ?? "");
  const targetTripId = String(formData.get("targetTripId") ?? "");
  // Optional note for the organizer ("I can only leave at 3:30"). Short, one paragraph.
  const requestNote = String(formData.get("requestNote") ?? "").replace(/\s+/g, " ").trim().slice(0, REQUEST_NOTE_MAX) || null;
  const backTo = poolIdInput ? `/pools/${poolIdInput}` : `/trips/${targetTripId}`;

  // (No "settle up first" block any more: OffCampus doesn't track payments.
  // Not paying is reported after the ride instead, -100 reliability.)

  const pending = await prisma.poolMember.count({ where: { userId: user.id, status: "REQUESTED" } });
  if (pending >= MAX_PENDING_REQUESTS) fail(backTo, "too_many");

  const blocked = await blockedUserIds(user.id);

  // ── What am I joining? A pool, or a single trip (maybe already in a pool). ──
  let existingPool = poolIdInput
    ? await prisma.pool.findFirst({ where: { id: poolIdInput, schoolId: user.schoolId }, include: poolInclude })
    : null;
  if (poolIdInput && !existingPool) fail(backTo, "unavailable");
  const target = poolIdInput
    ? null
    : await prisma.trip.findFirst({
        where: { id: targetTripId, schoolId: user.schoolId, listed: true, status: { in: ["OPEN", "POOLED"] }, latestDeparture: { gte: new Date() } },
      });
  if (!poolIdInput) {
    if (!target || target.userId === user.id || blocked.includes(target.userId)) fail(backTo, "unavailable");
    existingPool = await findPoolForTrip(target.id);
  }
  // The trips I'd be riding with.
  const groupTrips = existingPool ? approvedTrips(existingPool) : [target!];
  if (groupTrips.length === 0) fail(backTo, "unavailable");

  // Already asked (or in)? Stop before making anything.
  if (existingPool) {
    const me = existingPool.members.find((m) => m.userId === user.id);
    if (me?.status === "APPROVED" || me?.status === "REQUESTED") fail(`/pools/${existingPool.id}`, "already");
    if (me?.status === "DECLINED") fail(`/pools/${existingPool.id}`, "declined");
  }

  // ── My side of the ride ──
  let myTrip: Trip;
  if (myTripId) {
    // One of my posted trips: it must be mine, open, and still upcoming.
    const mine = await prisma.trip.findFirst({
      where: { id: myTripId, userId: user.id, status: "OPEN", latestDeparture: { gte: new Date() } },
    });
    if (!mine) fail(backTo, "trip");
    myTrip = mine;
  } else {
    // No trip posted: copy the ride. Only people and suitcases come from the form.
    const partySize = Math.round(Number(formData.get("partySize") ?? 1));
    const largeBags = Math.round(Number(formData.get("largeBags") ?? 0));
    if (!(partySize >= 1 && partySize <= MAX_PARTY) || !(largeBags >= 0 && largeBags <= 6)) fail(backTo, "join_details");
    if (user.payApps.length === 0) fail(backTo, "pay_apps");
    const base = groupTrips[0];
    const window = intersectWindows(groupTrips.map(windowOf)) ?? windowOf(base);
    const draft = {
      schoolId: user.schoolId,
      direction: base.direction,
      hotspotId: base.hotspotId,
      placeName: base.placeName,
      placeLat: base.placeLat,
      placeLng: base.placeLng,
      clusterId: base.clusterId,
      // Same terminal as the ride (airports): it's where they're all going.
      airportTerminal: base.airportTerminal,
      earliestDeparture: window.start,
      latestDeparture: window.end,
      partySize,
      largeBags,
      smallBags: 0,
      riderGender: user.gender, // private copy, used only for matching
      canUberSplit: user.payApps.includes("UBER"),
      payApps: user.payApps,
      listed: false,
    };
    // Check it fits (seats, luggage, women-only, Uber-only) before saving anything.
    const fit = checkGroup([...groupTrips, { ...draft, id: "new", userId: user.id }]);
    if (!fit.ok) fail(backTo, fit.reason);
    myTrip = await prisma.trip.create({ data: { ...draft, userId: user.id } });
  }

  // If anything below stops the request, a trip we just made is cancelled again.
  const failJoin = async (path: string, code: string): Promise<never> => {
    if (!myTripId) await prisma.trip.update({ where: { id: myTrip.id }, data: { status: "CANCELLED", cancelledAt: new Date() } });
    fail(path, code);
  };

  // Find the pool, or create one around the other student's trip.
  let poolId = existingPool?.id ?? "";
  if (!poolId && target) {
    // Check the two trips fit together before creating anything.
    const pairCheck = checkGroup([target, myTrip]);
    if (!pairCheck.ok) await failJoin(backTo, pairCheck.reason);

    const created = await prisma.pool.create({
      data: {
        schoolId: target.schoolId,
        creatorId: target.userId,
        bookerId: target.userId, // the organizer books by default; changeable in Milestone 4
        carSize: target.wantsXl || myTrip.wantsXl ? "XL" : "STANDARD",
        direction: target.direction,
        hotspotId: target.hotspotId,
        placeName: target.placeName,
        placeLat: target.placeLat,
        placeLng: target.placeLng,
        windowStart: target.earliestDeparture,
        windowEnd: target.latestDeparture,
        members: { create: { userId: target.userId, tripId: target.id, status: "APPROVED", approvedAt: new Date() } },
      },
    });
    await syncPool(prisma, created.id);
    poolId = created.id;
  }

  const pool = await prisma.pool.findFirst({ where: { id: poolId, schoolId: user.schoolId }, include: poolInclude });
  if (!pool) return failJoin(backTo, "unavailable");
  const poolPath = `/pools/${pool.id}`;

  // Nobody I've blocked (or who blocked me) can be in the pool.
  if (pool.members.some((m) => m.status === "APPROVED" && blocked.includes(m.userId))) await failJoin(backTo, "unavailable");

  const existingMember = pool.members.find((m) => m.userId === user.id);
  if (existingMember?.status === "APPROVED" || existingMember?.status === "REQUESTED") await failJoin(poolPath, "already");
  if (existingMember?.status === "DECLINED") await failJoin(poolPath, "declined");

  const check = canJoin(pool, myTrip);
  if (!check.ok) await failJoin(poolPath, check.reason);

  // Already riding with other people at that time? One car at a time.
  const joinWindow = intersectWindows([windowOf(myTrip), { start: pool.windowStart, end: pool.windowEnd }]) ?? windowOf(myTrip);
  if (await overlappingRide(prisma, user.id, joinWindow, pool.id)) await failJoin(poolPath, "in_other_ride");

  await prisma.poolMember.upsert({
    where: { poolId_userId: { poolId: pool.id, userId: user.id } },
    update: { status: "REQUESTED", tripId: myTrip.id, leftAt: null, requestNote, joinedAt: new Date() },
    create: { poolId: pool.id, userId: user.id, tripId: myTrip.id, status: "REQUESTED", requestNote },
  });

  const tz = user.school.timezone;
  queueNotifications([
    {
      userId: pool.creatorId,
      type: "JOIN_REQUEST",
      title: `${user.firstName} wants to join your ride to ${pool.placeName}`,
      body: `${formatDayLabel(myTrip.earliestDeparture, tz)}, ${formatWindow(myTrip.earliestDeparture, myTrip.latestDeparture, tz)}.${requestNote ? ` Their note: "${requestNote}".` : ""} Accept or decline in OffCampus.`,
      url: poolPath,
    },
  ]);

  redirect(`${poolPath}?requested=1`);
}

/** The organizer accepts or declines a join request. */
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
    // They joined without posting a trip: the hidden copy isn't needed any more.
    const unlisted = member.trip && !member.trip.listed;
    if (unlisted) {
      await prisma.trip.update({ where: { id: member.trip!.id }, data: { status: "CANCELLED", cancelledAt: new Date() } });
    }
    queueNotifications([
      {
        userId: member.userId,
        type: "POOL_UPDATED",
        title: `Your request for the ride to ${pool.placeName} wasn't accepted`,
        body: unlisted
          ? "Other rides may fit. Have a look in Rides, or post your own trip."
          : "Your trip is still listed in Rides, and other rides may fit. Check your suggested matches.",
        url: member.tripId && !unlisted ? `/trips/${member.tripId}` : "/board",
      },
    ]);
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

  // Someone in the ride blocked them (or they blocked someone in it): they
  // can't ride together. (Both could have asked before either was accepted.)
  const blocked = await blockedUserIds(member.userId);
  if (pool.members.some((m) => m.status === "APPROVED" && blocked.includes(m.userId))) {
    await prisma.poolMember.update({ where: { id: member.id }, data: { status: "WITHDRAWN" } });
    fail(poolPath, "cant_join");
  }

  // Already accepted into another ride at that time (they asked several)?
  const rideWindow = intersectWindows([windowOf(trip), { start: pool.windowStart, end: pool.windowEnd }]) ?? windowOf(trip);
  if (await overlappingRide(prisma, member.userId, rideWindow, pool.id)) {
    await prisma.poolMember.update({ where: { id: member.id }, data: { status: "WITHDRAWN" } });
    if (!trip.listed) await prisma.trip.update({ where: { id: trip.id }, data: { status: "CANCELLED", cancelledAt: new Date() } });
    fail(poolPath, "in_other_ride_them");
  }

  // All-or-nothing: either every step below happens, or none does.
  const accepted = await prisma.$transaction(async (tx) => {
    // Only if it's still waiting (they may have withdrawn a moment ago, or the
    // organizer tapped Accept on two devices).
    // approvedAt: their chat starts now, without the group's earlier messages.
    const claimed = await tx.poolMember.updateMany({ where: { id: member.id, status: "REQUESTED" }, data: { status: "APPROVED", approvedAt: new Date() } });
    if (claimed.count === 0) return false;
    // Their trip leaves any other pool or pending request.
    await removeTripFromPools(tx, trip.id, pool.id);
    // Their other requests for the same time (made with other trips, e.g.
    // "join straight away" on several rides) are withdrawn too, and the
    // hidden trips made for them are cancelled.
    const others = await tx.poolMember.findMany({
      where: {
        userId: member.userId,
        status: "REQUESTED",
        poolId: { not: pool.id },
        pool: { status: { in: [...ACTIVE_POOL_STATUSES] }, windowStart: { lt: rideWindow.end }, windowEnd: { gt: rideWindow.start } },
      },
      include: { trip: { select: { id: true, listed: true } } },
    });
    if (others.length > 0) {
      await tx.poolMember.updateMany({ where: { id: { in: others.map((o) => o.id) } }, data: { status: "WITHDRAWN" } });
      const hidden = others.flatMap((o) => (o.trip && !o.trip.listed && o.trip.id !== trip.id ? [o.trip.id] : []));
      if (hidden.length > 0) {
        await tx.trip.updateMany({ where: { id: { in: hidden }, status: "OPEN" }, data: { status: "CANCELLED", cancelledAt: new Date() } });
      }
    }
    await syncPool(tx, pool.id);
    const name = pool.members.find((m) => m.id === member.id)?.user.firstName ?? "Someone";
    await postSystemMessage(tx, pool.id, member.userId, `${name} joined the pool`);
    return true;
  });
  if (!accepted) fail(poolPath, "stale");

  const joinerName = pool.members.find((m) => m.id === member.id)?.user.firstName ?? "Someone";
  const othersInPool = pool.members.filter((m) => m.status === "APPROVED").map((m) => m.userId);
  queueNotifications([
    {
      userId: member.userId,
      type: "JOIN_APPROVED",
      title: `You're in! Ride to ${pool.placeName}`,
      body: `${user.firstName} accepted your request. ${MEET_THEN_CALL}`,
      url: poolPath,
    },
    ...forMembers(othersInPool, user.id, {
      type: "POOL_UPDATED",
      title: `${joinerName} joined your ride to ${pool.placeName}`,
      body: "Say hi in the group chat.",
      url: poolPath,
    }),
  ]);

  redirect(`${poolPath}?approved=1`);
}

/** Leave a pool (or withdraw a request). The pool updates for everyone else. */
export async function leavePool(formData: FormData) {
  const user = await requireProfile();
  const poolId = String(formData.get("poolId") ?? "");
  // Why they're leaving (their group sees it in the chat and the email).
  const reasonKey = leaveReason(formData.get("reason"));
  const reason = LEAVE_REASONS[reasonKey];
  const name = user.firstName ?? "Someone";

  const member = await prisma.poolMember.findUnique({ where: { poolId_userId: { poolId, userId: user.id } }, include: { trip: true } });
  if (!member || (member.status !== "APPROVED" && member.status !== "REQUESTED")) redirect(`/pools/${poolId}`);
  // Joined without posting a trip? Leaving cancels that hidden trip too.
  const unlisted = Boolean(member.trip && !member.trip.listed);
  // Once the ride has left (or is over), there's nothing to leave: the page
  // says "The ride has left". (A page left open could still send this.)
  if (member.status === "APPROVED") {
    const ride = await prisma.pool.findUnique({ where: { id: poolId }, select: { status: true, pickupTime: true, windowEnd: true } });
    if (!ride || !ACTIVE_POOL_STATUSES.includes(ride.status as (typeof ACTIVE_POOL_STATUSES)[number]) || hasLeft(ride)) redirect(`/pools/${poolId}`);
  }

  // Was I the organizer? (Then the next rider takes over.)
  const wasOrganizer = (await prisma.pool.findUnique({ where: { id: poolId }, select: { creatorId: true } }))?.creatorId === user.id;
  // People still waiting on a request to join. They're told too (below), and
  // if everyone leaves, their requests close, so look them up before that.
  const waiting =
    member.status === "APPROVED"
      ? (await prisma.poolMember.findMany({ where: { poolId, status: "REQUESTED" }, select: { userId: true } })).map((m) => m.userId)
      : [];

  await prisma.$transaction(async (tx) => {
    if (unlisted) {
      await tx.trip.update({ where: { id: member.tripId! }, data: { status: "CANCELLED", cancelledAt: new Date() } });
    }
    if (member.status === "REQUESTED") {
      await tx.poolMember.update({ where: { id: member.id }, data: { status: "WITHDRAWN" } });
      return;
    }
    // No points here: the riders still in the ride can rate it (see leftRideEmail).
    await tx.poolMember.update({ where: { id: member.id }, data: { status: "LEFT", leftAt: new Date(), leaveReason: reasonKey } });
    await postSystemMessage(tx, poolId, user.id, `${name} left the pool: ${reason.says}.`);
    // My trip goes back on the board so I can find another ride.
    if (member.tripId && !unlisted) {
      await tx.trip.updateMany({
        where: { id: member.tripId, status: "POOLED", latestDeparture: { gte: new Date() } },
        data: { status: "OPEN" },
      });
    }
    await syncPool(tx, poolId);
  });

  if (member.status === "APPROVED") {
    const pool = await prisma.pool.findUnique({
      where: { id: poolId },
      select: {
        placeName: true,
        status: true,
        pickupTime: true,
        windowStart: true,
        pickupSpot: true,
        creatorId: true,
        creator: { select: { firstName: true } },
        members: { where: { status: "APPROVED" }, select: { userId: true } },
      },
    });
    // The person who left: a confirmation, so they know it went through.
    if (pool) {
      queueNotifications([
        {
          userId: user.id,
          type: "POOL_UPDATED",
          title: `You left your pool to ${pool.placeName}`,
          body: `You're no longer in this pool, and your group has been told why. ${
            member.tripId && !unlisted
              ? "Your trip is still posted, so you can change the time and find a new ride."
              : "You can look for another ride any time."
          }`,
          url: member.tripId && !unlisted ? `/trips/${member.tripId}` : "/board",
        },
      ]);
    }
    // (Everyone left? syncPool tells the people who asked to join.)
    if (pool && pool.status !== "CANCELLED") {
      // I was the organizer: tell whoever took over.
      const newOrganizer =
        wasOrganizer && pool.members.length >= 2 && pool.creatorId !== user.id && pool.members.some((m) => m.userId === pool.creatorId)
          ? pool.creatorId
          : null;
      // The organizer left: waiting requests now go to whoever took over.
      const organizerChanged = wasOrganizer && pool.creatorId !== user.id;
      // When the ride is, for the email to the others ("Today · 3:30 PM").
      const tz = user.school.timezone;
      const leavesAt = pool.pickupTime ?? pool.windowStart;
      const time = formatTime(leavesAt, tz);
      const when = `${formatDayLabel(leavesAt, tz)} · ${time}`;
      const waitLine =
        organizerChanged && waiting.length > 0
          ? ` ${waiting.length} ${waiting.length === 1 ? "person is" : "people are"} waiting for you to accept or decline their request.`
          : "";
      queueNotifications([
        // The new organizer gets ONE email: who left, why, and that they're in charge now.
        ...(newOrganizer
          ? [{
              userId: newOrganizer,
              type: "POOL_UPDATED" as const,
              title: `You're now the organizer of your ride to ${pool.placeName}`,
              body: `${name} left because ${reason.says}, so you took over (you joined next). You accept or decline new riders and can change the meeting spot.${waitLine}${reasonKey === "flight_delayed" ? "" : `\n\nWas this a problem for you? You can review ${name} on the ride page.`}`,
              url: `/pools/${poolId}`,
            }]
          : []),
        // Everyone else: who left, why, what now, and a button to review them.
        ...forMembers(pool.members.map((m) => m.userId).filter((id) => id !== newOrganizer), user.id, {
          type: "POOL_UPDATED",
          ...leftRideEmail({
            name,
            leaverId: user.id,
            poolId,
            placeName: pool.placeName,
            when,
            time,
            spot: pool.pickupSpot,
            why: `They said: \u201c${reason.label}.\u201d`,
            ridersLeft: pool.members.length,
            canRate: reasonKey !== "flight_delayed", // a changed flight isn't their fault
          }),
        }),
        // People waiting on a request: the ride changed, so they know before they're accepted.
        ...forMembers(waiting, user.id, {
          type: "POOL_UPDATED",
          title: `${name} left the pool to ${pool.placeName} you asked to join`,
          body: `It now has ${pool.members.length} ${pool.members.length === 1 ? "rider" : "riders"}. ${
            organizerChanged
              ? `Your request now goes to ${pool.creator.firstName ?? "the new organizer"}, who's the organizer now.`
              : "Your request is still waiting for the organizer."
          }`,
          url: `/pools/${poolId}`,
        }),
      ]);
    }
  }

  // Show "You've left the ride" on the next page (never a blank page).
  const flag = member.status === "REQUESTED" ? "withdrawn=1" : "left=1";
  redirect(member.tripId && !unlisted ? `/trips/${member.tripId}?${flag}` : `/board?${flag}`);
}

/**
 * The organizer sets where everyone meets (and when). Riders meet there in
 * person, then one of them books the car. Only approved members see this.
 *   spot=auto          → let the app choose from the riders' picks
 *   spot=spot:<id>     → a meeting spot from the list
 *   spot=terminal:<t>  → an airport terminal (rides back from the airport)
 *   spot=other         → somewhere specific: a landmark AND the street
 */
export async function setPickup(formData: FormData) {
  const user = await requireProfile();
  const poolId = String(formData.get("poolId") ?? "");
  const spot = String(formData.get("spot") ?? "");
  const spotOther = String(formData.get("spotOther") ?? "").trim();
  const spotStreet = String(formData.get("spotStreet") ?? "").trim();
  const time = String(formData.get("time") ?? "");
  const note = String(formData.get("note") ?? "").trim();

  const pool = await prisma.pool.findFirst({
    where: { id: poolId, schoolId: user.schoolId, status: { in: ["OPEN", "FULL", "BOOKED"] } },
    include: { hotspot: { select: { name: true, slug: true, terminals: true, lat: true, lng: true } } },
  });
  if (!pool) redirect("/trips");
  const poolPath = `/pools/${pool.id}`;
  if (pool.creatorId !== user.id) fail(poolPath, "not_organizer");
  if (spotOther.length > 80 || spotStreet.length > 60 || note.length > 200) fail(poolPath, "pickup_note");

  // "Let the app choose": hand it back to the automatic pick.
  if (spot === "auto") {
    await prisma.$transaction(async (tx) => {
      await tx.pool.update({ where: { id: pool.id }, data: { pickupAuto: true, pickupSpot: null } });
      await applyAutoMeetingSpot(tx, pool.id);
    });
    return stay(pool.id);
  }

  // Work out the spot's name and map point from what was picked.
  // Coordinates come from the database, never from the browser.
  let pickup: { pickupSpot: string; pickupLat: number | null; pickupLng: number | null };
  // The spot's own "where exactly to stand" line.
  let defaultNote: string | null = null;
  if (spot.startsWith("spot:")) {
    const allowed =
      pool.direction === "FROM_CAMPUS" ? await campusMeetingSpots(prisma, user.schoolId) : await placeMeetingSpots(prisma, pool);
    const chosen = allowed.find((s) => s.id === spot.slice("spot:".length));
    if (!chosen) fail(poolPath, "pickup_spot");
    pickup = { pickupSpot: chosen.name, pickupLat: chosen.lat, pickupLng: chosen.lng };
    defaultNote = spotNote(chosen);
  } else if (spot.startsWith("terminal:") && pool.direction === "TO_CAMPUS") {
    const terminal = spot.slice("terminal:".length);
    if (!pool.hotspot?.terminals.includes(terminal)) fail(poolPath, "pickup_spot");
    const at = airportMeetSpot(pool.hotspot, terminal);
    pickup = { pickupSpot: at.spot, pickupLat: pool.hotspot.lat, pickupLng: pool.hotspot.lng };
    defaultNote = at.note;
  } else if (spot === "other") {
    // Somewhere specific: both a landmark ("In front of Blue Bottle Coffee")
    // and the street it's on, so nobody has to guess.
    if (!spotOther || !spotStreet) fail(poolPath, "pickup_specific");
    pickup = { pickupSpot: spotOther, pickupLat: null, pickupLng: null };
    defaultNote = `On ${spotStreet}.`;
  } else {
    fail(poolPath, "pickup_spot");
  }

  // The time: blank = let the app pick (when everyone can make it).
  // If given, it must be inside the shared window.
  const window = { start: pool.windowStart, end: pool.windowEnd };
  let pickupTime: Date = autoPickupTime(window);
  const pickupTimeAuto = !time;
  if (time) {
    const typed = pickupTimeInWindow(time, window, user.school.timezone);
    if (!typed) fail(poolPath, "pickup_time");
    pickupTime = typed;
  }

  // The spot's own "where exactly" line, plus the organizer's extra detail (if any).
  const savedNote = [defaultNote, note].filter(Boolean).join(" ") || null;
  await prisma.$transaction(async (tx) => {
    await tx.pool.update({
      where: { id: pool.id },
      // The organizer chose, so the app stops changing it automatically.
      data: { ...pickup, pickupTime, pickupTimeAuto, pickupNote: savedNote, pickupAuto: false },
    });
    // Post it to the pool chat, so everyone has the exact spot in one place.
    const whenText = pickupTime ? formatTime(pickupTime, user.school.timezone) : null;
    await postSystemMessage(tx, pool.id, user.id, meetingSpotMessage(pickup.pickupSpot, savedNote, user.firstName ?? "The organizer", whenText));
  });
  const members = await prisma.poolMember.findMany({ where: { poolId: pool.id, status: "APPROVED" }, select: { userId: true } });
  const when = pickupTime ? ` at ${formatTime(pickupTime, user.school.timezone)}` : "";
  queueNotifications(
    forMembers(members.map((m) => m.userId), user.id, {
      type: "POOL_UPDATED",
      title: `Meeting spot set for your ride to ${pool.placeName}`,
      body: `${pickup.pickupSpot}${when}.`,
      url: poolPath,
    }),
  );
  stay(pool.id);
}
