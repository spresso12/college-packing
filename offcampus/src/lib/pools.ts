// Pools: groups of compatible trips riding in one car.
//
// How a pool forms:
//   1. Jordan sees Maya's trip to SFO and taps "Request to join" with his own trip.
//   2. If Maya's trip isn't in a pool yet, we create one with Maya as the organizer.
//   3. Maya approves Jordan. Both trips are now "POOLED".
//   4. More students can request to join until the car is full.
//
// `syncPool` is the one place that recalculates a pool after anything changes
// (approve, leave, cancel), so the rules live in one spot.
import type { Prisma, PrismaClient, Trip } from "@prisma/client";
import { prisma } from "@/lib/db";
import { checkGroup, intersectWindows, windowOf, type MatchableTrip, groupCarSize } from "@/lib/matching";
import { seatsLeft, type CarSize } from "@/lib/vehicle";
import { postSystemMessage } from "@/lib/chat";
import { defaultSplit } from "@/lib/pay-paths";
import { estimateFare, perPersonRange, fareForCarSize } from "@/lib/cost";
import { haversineKm } from "@/lib/geo";
import { autoPickupTime, pickupOutsideWindow } from "@/lib/pickup";
import { applyAutoMeetingSpot } from "@/lib/meeting-spots";
import { isLateNight } from "@/lib/trips";
import { chooseBooker } from "@/lib/booker";
import { queueNotifications } from "@/lib/notify";

type Db = PrismaClient | Prisma.TransactionClient;

/** Pools that are still "live" (not completed or cancelled). */
export const ACTIVE_POOL_STATUSES = ["OPEN", "FULL", "BOOKED"] as const;

/** Public profile fields that other pool members may see. */
export const publicUserSelect = {
  id: true,
  firstName: true,
  image: true,
  completedRides: true,
  reliabilityScore: true,
  // How they can pay (shown to matches: "Uber, Venmo"). Not sensitive.
  payApps: true,
} satisfies Prisma.UserSelect;

/** Everything needed to show a pool. */
export const poolInclude = {
  members: {
    // campusSpot is private: only show it to members of this pool.
    include: { user: { select: publicUserSelect }, trip: { include: { campusSpot: { select: { id: true, name: true } } } } },
    orderBy: { joinedAt: "asc" },
  },
  hotspot: { select: { category: true, slug: true, terminals: true, address: true } },
} satisfies Prisma.PoolInclude;

export type PoolWithMembers = Prisma.PoolGetPayload<{ include: typeof poolInclude }>;

export function approvedMembers(pool: PoolWithMembers) {
  return pool.members.filter((m) => m.status === "APPROVED" && m.trip);
}

export function approvedTrips(pool: PoolWithMembers): Trip[] {
  return approvedMembers(pool).map((m) => m.trip!);
}

export function ridersIn(trips: { partySize: number }[]): number {
  return trips.reduce((sum, t) => sum + t.partySize, 0);
}

/** Fare estimate for a set of trips going to the same place, in a car of this size. */
export function fareFor(
  trips: { costEstimateCents: number | null; placeLat: number; placeLng: number }[],
  campus: { lat: number; lng: number },
  size: CarSize = "STANDARD",
) {
  const first = trips[0];
  const km = first ? haversineKm(campus, { lat: first.placeLat, lng: first.placeLng }) : 0;
  return fareForCarSize(estimateFare(trips.map((t) => t.costEstimateCents ?? 0), km), size);
}

/** Per-person range for these trips riding together. */
export function shareFor(
  trips: { costEstimateCents: number | null; placeLat: number; placeLng: number; partySize: number }[],
  campus: { lat: number; lng: number },
  size: CarSize = "STANDARD",
) {
  const fare = fareFor(trips, campus, size);
  return { fare, perPerson: perPersonRange(fare, ridersIn(trips)) };
}

/** The live pool where this trip is an approved member, if any. */
export async function findPoolForTrip(tripId: string, db: Db = prisma) {
  return db.pool.findFirst({
    where: { status: { in: [...ACTIVE_POOL_STATUSES] }, members: { some: { tripId, status: "APPROVED" } } },
    include: poolInclude,
  });
}

/** Has this ride left? (Its leave time, or the end of its window without one.) */
export function hasLeft(ride: { pickupTime: Date | null; windowEnd: Date }, now: Date = new Date()): boolean {
  return (ride.pickupTime ?? ride.windowEnd) <= now;
}

/**
 * Is this person already riding with someone else in another live ride at an
 * overlapping time? (Their own ride with nobody else in it doesn't count.)
 * Stops one student from being accepted into two cars for the same time.
 */
export async function overlappingRide(db: Db, userId: string, window: { start: Date; end: Date }, exceptPoolId?: string) {
  return db.poolMember.findFirst({
    where: {
      userId,
      status: "APPROVED",
      ...(exceptPoolId ? { poolId: { not: exceptPoolId } } : {}),
      pool: {
        status: { in: [...ACTIVE_POOL_STATUSES] },
        windowStart: { lt: window.end },
        windowEnd: { gt: window.start },
        members: { some: { status: "APPROVED", userId: { not: userId } } },
      },
    },
    select: { poolId: true },
  });
}

/**
 * Recalculates a pool after members change:
 *   - shared window = overlap of approved members' windows
 *   - status FULL when no seats are left, otherwise OPEN
 *   - trips are POOLED while 2+ people are approved, otherwise back to OPEN
 *   - the organizer moves to the next member if they left (same for the booker)
 *   - before booking, everyone re-confirms their share
 *   - a pool with nobody left is cancelled (pending requests declined)
 */
export async function syncPool(db: Db, poolId: string) {
  const pool = await db.pool.findUniqueOrThrow({ where: { id: poolId }, include: { ...poolInclude, school: true } });
  // A finished or cancelled ride stays as it is (someone leaving from an old
  // page must not reopen it).
  if (pool.status === "COMPLETED" || pool.status === "CANCELLED") return;
  const approved = approvedMembers(pool);

  if (approved.length === 0) {
    // Nobody is riding any more: close the waiting requests and tell those people.
    const waiting = pool.members.filter((m) => m.status === "REQUESTED");
    await db.poolMember.updateMany({ where: { poolId, status: "REQUESTED" }, data: { status: "DECLINED" } });
    // Someone who asked without posting a trip: that hidden trip isn't needed any more.
    const hidden = waiting.flatMap((m) => (m.trip && !m.trip.listed ? [m.trip.id] : []));
    if (hidden.length > 0) {
      await db.trip.updateMany({ where: { id: { in: hidden }, status: "OPEN" }, data: { status: "CANCELLED", cancelledAt: new Date() } });
    }
    await db.pool.update({ where: { id: poolId }, data: { status: "CANCELLED", cancelledAt: new Date() } });
    queueNotifications(
      waiting.map((m) => ({
        userId: m.userId,
        type: "POOL_UPDATED" as const,
        title: `The pool to ${pool.placeName} you asked to join isn't happening`,
        body: m.trip?.listed
          ? "The person you asked to ride with isn't going any more, so your request was closed. Your trip is still posted, so you can find another ride."
          : "The person you asked to ride with isn't going any more, so your request was closed. Have a look in Rides for another ride.",
        url: m.trip?.listed ? `/trips/${m.trip.id}` : "/board",
        dedupeKey: `request-closed:${m.id}`,
      })),
    );
    return;
  }

  const trips = approved.map((m) => m.trip!);
  const window = intersectWindows(trips.map(windowOf)) ?? windowOf(trips[0]);
  // A rider who asked for an UberXL makes the whole pool an XL (until booked).
  const carSize = pool.status === "BOOKED" ? pool.carSize : groupCarSize(trips, pool.carSize);
  const fare = fareFor(trips, { lat: pool.school.campusLat, lng: pool.school.campusLng }, carSize);
  const organizerStillIn = approved.some((m) => m.userId === pool.creatorId);
  const creatorId = organizerStillIn ? pool.creatorId : approved[0].userId;
  // The app picks who books (see chooseBooker). Once booked, it never changes.
  // A new booker starts fresh: the old booker's payment handles are cleared.
  const bookerId =
    pool.status === "BOOKED"
      ? pool.bookerId
      : chooseBooker(approved.map((m) => ({ userId: m.userId, ...m.user })), pool.bookerId, creatorId);
  // How to split: Split Fare if everyone has Uber, else "pay me back". If some
  // riders can only use Split Fare, it stays Split Fare and the riders without
  // Uber pay the booker directly (see defaultSplit in lib/pay-paths.ts).
  const bookerUser = approved.find((m) => m.userId === bookerId)?.user;
  const riders = approved.filter((m) => m.userId !== bookerId).map((m) => m.user);
  const split = bookerUser ? defaultSplit(bookerUser, riders) : ("PAY_BOOKER" as const);
  const bookerChange =
    bookerId === pool.bookerId
      ? {}
      : {
          bookerId,
          payVenmo: null,
          payCashtag: null,
          payZelle: null,
          splitMethod: split,
        };
  const switchToPayBack =
    pool.status !== "BOOKED" && pool.splitMethod === "UBER_SPLIT_FARE" && split === "PAY_BOOKER";

  await db.pool.update({
    where: { id: poolId },
    data: {
      windowStart: window.start,
      windowEnd: window.end,
      creatorId,
      ...(switchToPayBack ? { splitMethod: "PAY_BOOKER" as const } : {}),
      carSize,
      ...bookerChange,
      estFareLowCents: fare.lowCents,
      estFareHighCents: fare.highCents,
      // Late-night / early-morning rides get safe-ride check-ins.
      needsSafeRideCheckin: isLateNight({ earliestDeparture: window.start, latestDeparture: window.end }, pool.school.timezone),
      // Women-only rides: if any rider asked for it, the whole pool is restricted.
      sameGenderOnly: trips.some((t) => t.sameGenderOnly),
      // "Uber Split Fare only": remembered so the booker sees that a rider asked
      // for it. The booker can still switch to "pay me back" (everyone is told).
      appSplitOnly: trips.some((t) => t.appSplitOnly),
      // One leave time for everyone. The app picks it (start of the shared
      // window, rounded to 15 minutes) unless the organizer chose one. If the
      // organizer's time no longer fits the window, the app takes over again.
      // Once booked, the time stays put.
      // Once the leave time has passed, the ride has left: the time stays put
      // (otherwise someone leaving at 5:10 would move a 5:00 ride to 5:15 and
      // put it back in Rides for others to join).
      // While only one person is in it, there's no meeting yet, so no leave
      // time: it's open to join until the end of its window (otherwise a
      // request sent at noon would be closed at the trip's earliest time,
      // before its owner could even answer).
      ...(pool.status === "BOOKED" || (pool.pickupTime && pool.pickupTime <= new Date())
        ? {}
        : approved.length < 2 && pool.pickupTimeAuto
          ? { pickupTime: null }
          : pool.pickupTimeAuto || pickupOutsideWindow(pool.pickupTime, window)
          ? { pickupTime: autoPickupTime(window), pickupTimeAuto: true }
          : {}),
      // Once booked (Milestone 4), the status stays BOOKED.
      status: pool.status === "BOOKED" ? "BOOKED" : seatsLeft(trips, carSize) === 0 ? "FULL" : "OPEN",
    },
  });

  if (carSize === "XL" && pool.carSize !== "XL" && approved.length >= 2) {
    const asker = approved.find((m) => m.trip?.wantsXl)?.user.firstName ?? "A rider";
    await postSystemMessage(db, poolId, creatorId, `${asker} asked for an UberXL.`);
  }
  // (No "who pays whom" chat message: riders sort out paying in person.)

  await db.trip.updateMany({
    where: { id: { in: trips.map((t) => t.id) }, status: { in: ["OPEN", "POOLED"] } },
    data: { status: approved.length >= 2 ? "POOLED" : "OPEN" },
  });
  // The organizer left: the next rider (who joined first) takes over, and
  // the group is told in the chat. (leavePool also emails the new organizer.)
  if (!organizerStillIn && approved.length >= 2) {
    const name = approved[0].user.firstName ?? "The next rider";
    await postSystemMessage(db, poolId, creatorId, `${name} is now the organizer: they accept new riders and can change the meeting spot.`);
  }

  // Someone who joined without posting a trip, and now rides alone (everyone
  // else left): their trip is shown in Rides, so others can still join them.
  if (approved.length === 1) {
    await db.trip.updateMany({ where: { id: trips[0].id, listed: false }, data: { listed: true } });
  }

  // The app picks (or updates) the meeting spot from the riders' choices,
  // unless the organizer already chose one themselves.
  await applyAutoMeetingSpot(db, poolId);
}

/**
 * Takes a trip out of every pool it's part of (approved -> LEFT,
 * requested -> WITHDRAWN), except `keepPoolId`. Used when a trip joins a
 * different pool or is cancelled.
 */
export async function removeTripFromPools(db: Db, tripId: string, keepPoolId?: string) {
  const memberships = await db.poolMember.findMany({
    where: {
      tripId,
      status: { in: ["APPROVED", "REQUESTED"] },
      pool: { status: { in: [...ACTIVE_POOL_STATUSES] } },
      ...(keepPoolId ? { poolId: { not: keepPoolId } } : {}),
    },
  });
  for (const m of memberships) {
    await db.poolMember.update({
      where: { id: m.id },
      data: m.status === "APPROVED" ? { status: "LEFT", leftAt: new Date() } : { status: "WITHDRAWN" },
    });
    if (m.status === "APPROVED") await syncPool(db, m.poolId);
  }
}

/**
 * The email to the riders still in a ride when someone leaves it: who left
 * and why, what happens now, and (unless it wasn't their fault) a button to
 * review them. Leaving doesn't lower anyone's score by itself: the riders left
 * behind decide (one choice on /report, e.g. "Left at the last minute"). A
 * changed or delayed flight isn't their fault, so there's nothing to review.
 * The person who left never sees who reviewed them or how many points it cost.
 */
export function leftRideEmail(o: {
  name: string; // who left
  leaverId: string;
  poolId: string;
  placeName: string;
  when: string; // "Today · 6:00 PM"
  time: string; // "6:00 PM"
  spot: string | null; // the meeting spot, if set
  why: string; // e.g. 'They said: "My plans changed."'
  ridersLeft: number; // riders still in the ride
  canRate: boolean; // false when it wasn't their fault (their flight changed)
}) {
  return {
    title: `${o.name} left your pool to ${o.placeName}`,
    body: [
      `${o.name} left your pool to ${o.placeName} (${o.when}). ${o.why}`,
      o.ridersLeft >= 2
        ? `What now: the rest of you still meet${o.spot ? ` at ${o.spot}` : ""} at ${o.time} and go together.`
        : "What now: you're the only one left. Your ride stays open, so someone new can join, or you can look for another ride.",
      o.canRate ? `Was this a problem for you? Tap below to review ${o.name}. They won't see who reviewed them.` : "",
    ]
      .filter(Boolean)
      .join("\n\n"),
    url: o.canRate ? `/report?user=${o.leaverId}&pool=${o.poolId}` : `/pools/${o.poolId}`,
  };
}

/**
 * Rides stop showing up (and taking requests) once their leave time has
 * passed, so nobody asks to join a car that already left. Requests close to
 * the leave time are fine: the group has to accept anyone new, and won't if
 * it's too late. (Raise this to stop requests earlier, e.g. 30.)
 */
export const JOIN_CLOSES_MINUTES = 0;

/** The last moment someone can ask to join: when it leaves. */
export function joinClosesAt(ride: { pickupTime: Date | null; windowEnd: Date }): Date {
  // A pool leaves at its pickup time (set automatically once 2 people match).
  // Without one, it could leave as late as the end of its window.
  return new Date((ride.pickupTime ?? ride.windowEnd).getTime() - JOIN_CLOSES_MINUTES * 60_000);
}

/** Can `trip` join this pool right now? */
export function canJoin(pool: PoolWithMembers, trip: MatchableTrip, now: Date = new Date()) {
  if (pool.status !== "OPEN" || joinClosesAt(pool) <= now) return { ok: false as const, reason: "pool_closed" as const };
  // The group already agreed on a leave time: it has to work for you too.
  if (pool.pickupTime && !pool.pickupTimeAuto && (pool.pickupTime < trip.earliestDeparture || pool.pickupTime > trip.latestDeparture)) {
    return { ok: false as const, reason: "no_time_overlap" as const };
  }
  return checkGroup([...approvedTrips(pool), trip], pool.carSize);
}

/**
 * Why someone leaves a ride. Their group sees it in the chat and the email.
 * Leaving NEVER costs reliability points, whatever the reason: the app can't
 * tell whose fault a delay is. Only not showing up without leaving can be
 * reported (a no-show).
 */
export const LEAVE_REASONS = {
  // Only offered on airport rides (to or from the airport).
  flight_delayed: { label: "My flight changed or got delayed", says: "their flight changed or got delayed" },
  time_changed: { label: "I can't leave at this time any more", says: "they can't leave at this time any more" },
  plans_changed: { label: "My plans changed", says: "their plans changed" },
  other: { label: "Something else came up", says: "something came up" },
} as const;
export type LeaveReason = keyof typeof LEAVE_REASONS;
export function leaveReason(value: unknown): LeaveReason {
  return typeof value === "string" && value in LEAVE_REASONS ? (value as LeaveReason) : "other";
}
