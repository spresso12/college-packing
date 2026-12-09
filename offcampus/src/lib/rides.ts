// After the ride: closing finished pools, ratings, and the share-status link.
import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/db";
import { recordReliability } from "@/lib/reliability";
import { queueNotifications, type NewNotification } from "@/lib/notify";

// A ride counts as finished this long after it leaves (its leave time, or the
// end of its window if it never got one). Nobody has to tap anything: the
// drive itself takes about an hour, so 2 hours later it's surely over.
export const COMPLETE_AFTER_HOURS = 2;
// Riders can report each other (didn't show up, late, didn't pay) for this many
// days after the ride.
export const RATING_DAYS = 14;

/** True while a ride can still be reported: not yet closed, or closed under RATING_DAYS ago. */
export function reportWindowOpen(completedAt: Date | null, now = new Date()): boolean {
  return !completedAt || now.getTime() - completedAt.getTime() < RATING_DAYS * 86_400_000;
}
// A share-status link keeps working this long after the departure window.
export const SHARE_LINK_HOURS = 12;

/**
 * Closes rides once they've left, then finishes them.
 *   1. Leave time passed: nobody new can join, so requests still waiting are
 *      closed (and told), and a ride with only one person left is cancelled.
 *   2. COMPLETE_AFTER_HOURS after the leave time: pools with 2+
 *      riders become COMPLETED and each rider who showed up has the ride
 *      counted (no points: scores only go down); pools that never filled
 *      are CANCELLED.
 * Run by the scheduled jobs (src/lib/jobs.ts), and also when someone opens
 * "My trips" or a pool page so they never see a stale ride.
 */
/** When a ride counts as finished (see COMPLETE_AFTER_HOURS). */
export function finishesAt(ride: { pickupTime: Date | null; windowEnd: Date }): Date {
  return new Date((ride.pickupTime ?? ride.windowEnd).getTime() + COMPLETE_AFTER_HOURS * 3600_000);
}

export async function completeFinishedPools(schoolId: string) {
  await closeDepartedPools(schoolId);
  const cutoff = new Date(Date.now() - COMPLETE_AFTER_HOURS * 3600_000);
  const finished = await prisma.pool.findMany({
    where: {
      schoolId,
      status: { in: ["OPEN", "FULL", "BOOKED"] },
      // Left at least COMPLETE_AFTER_HOURS ago.
      OR: [{ pickupTime: { lt: cutoff } }, { pickupTime: null, windowEnd: { lt: cutoff } }],
    },
    include: { members: { where: { status: "APPROVED" } } },
    take: 50,
  });

  for (const pool of finished) {
    await prisma.$transaction(async (tx) => {
      // Re-check inside the transaction so two page loads can't both complete it.
      const claimed = await tx.pool.updateMany({
        where: { id: pool.id, status: { in: ["OPEN", "FULL", "BOOKED"] } },
        data: pool.members.length >= 2
          ? { status: "COMPLETED", completedAt: new Date() }
          : { status: "CANCELLED", cancelledAt: new Date() },
      });
      if (claimed.count === 0) return; // someone else already closed it
      await tx.poolMember.updateMany({ where: { poolId: pool.id, status: "REQUESTED" }, data: { status: "DECLINED" } });
      if (pool.members.length < 2) return;
      const tripIds = pool.members.flatMap((m) => (m.tripId ? [m.tripId] : []));
      await tx.trip.updateMany({ where: { id: { in: tripIds }, status: "POOLED" }, data: { status: "COMPLETED" } });
      for (const m of pool.members) {
        if (!m.noShowAt) await recordReliability(tx, m.userId, pool.id, "COMPLETED_RIDE");
      }
    });
  }
}

/**
 * Rides whose leave time has passed (joinClosesAt): they're not taking anyone
 * new. Requests still waiting are closed and the person is told, and a ride
 * with only one rider left (everyone else left) is cancelled: there's no one
 * to share with any more.
 */
async function closeDepartedPools(schoolId: string, now = new Date()) {
  const departed = await prisma.pool.findMany({
    where: {
      schoolId,
      status: { in: ["OPEN", "FULL", "BOOKED"] },
      OR: [{ pickupTime: { lte: now } }, { pickupTime: null, windowEnd: { lte: now } }],
      // Only the ones with something to close.
      members: { some: { status: { in: ["REQUESTED", "APPROVED"] } } },
    },
    select: { id: true, placeName: true, members: { where: { status: { in: ["REQUESTED", "APPROVED"] } }, select: { id: true, userId: true, status: true, tripId: true } } },
    orderBy: { windowEnd: "asc" },
    take: 200,
  });

  const notes: NewNotification[] = [];
  for (const pool of departed) {
    const waiting = pool.members.filter((m) => m.status === "REQUESTED");
    const riders = pool.members.filter((m) => m.status === "APPROVED");
    if (waiting.length === 0 && riders.length >= 2) continue; // nothing to do yet
    await prisma.$transaction(async (tx) => {
      if (waiting.length > 0) {
        await tx.poolMember.updateMany({ where: { id: { in: waiting.map((m) => m.id) }, status: "REQUESTED" }, data: { status: "DECLINED" } });
      }
      if (riders.length < 2) {
        await tx.pool.updateMany({ where: { id: pool.id, status: { in: ["OPEN", "FULL", "BOOKED"] } }, data: { status: "CANCELLED", cancelledAt: now } });
        // The one rider left is a normal trip again: others can still join them
        // (while their own time window is open).
        const tripIds = riders.flatMap((m) => (m.tripId ? [m.tripId] : []));
        await tx.trip.updateMany({ where: { id: { in: tripIds }, status: "POOLED" }, data: { status: "OPEN", listed: true } });
      }
    });
    for (const m of waiting) {
      notes.push({
        userId: m.userId,
        type: "POOL_UPDATED",
        title: `Your request to join the pool to ${pool.placeName} closed`,
        body: "It wasn't accepted before the pool's leave time, so it closed on its own. You can look for another pool any time.",
        url: "/board",
        dedupeKey: `departed:${m.id}`,
      });
    }
  }

  // Requests still waiting when the asker's OWN time window has ended (a
  // one-person pool stays open until the end of its owner's window, which can
  // be later): nobody answered in time, so they close too.
  const expired = await prisma.poolMember.findMany({
    where: { status: "REQUESTED", trip: { latestDeparture: { lte: now } }, pool: { schoolId, status: { in: ["OPEN", "FULL", "BOOKED"] } } },
    select: { id: true, userId: true, pool: { select: { placeName: true } } },
    take: 200,
  });
  if (expired.length > 0) {
    await prisma.poolMember.updateMany({ where: { id: { in: expired.map((m) => m.id) }, status: "REQUESTED" }, data: { status: "DECLINED" } });
    for (const m of expired) {
      notes.push({
        userId: m.userId,
        type: "POOL_UPDATED",
        title: `Your request to join the pool to ${m.pool.placeName} closed`,
        body: "Nobody answered before your time window ended, so it closed on its own. You can look for another pool any time.",
        url: "/board",
        dedupeKey: `request-expired:${m.id}`,
      });
    }
  }
  if (notes.length > 0) queueNotifications(notes);
}

/** A long random token for share links (impossible to guess). */
export function newShareToken(): string {
  return randomBytes(18).toString("base64url");
}

/** Is a share link for this pool still allowed to work? */
export function shareLinkActive(pool: { windowEnd: Date; status: string }, now: Date = new Date()): boolean {
  if (pool.status === "CANCELLED") return false;
  return now.getTime() < pool.windowEnd.getTime() + SHARE_LINK_HOURS * 3600_000;
}

export type TrackRecord = { rides: number; noShows: number; unpaid: number };

/**
 * Each student's history, shown next to their name: finished rides, no-shows
 * and unpaid shares (penalties a moderator undid don't count).
 */
export async function trackRecords(userIds: string[]): Promise<Map<string, TrackRecord>> {
  const rows = await prisma.reliabilityEvent.groupBy({
    by: ["userId", "type"],
    where: { userId: { in: userIds }, type: { in: ["COMPLETED_RIDE", "NO_SHOW", "UNPAID_SHARE"] } },
    _count: { _all: true },
  });
  const records = new Map<string, TrackRecord>(userIds.map((id) => [id, { rides: 0, noShows: 0, unpaid: 0 }]));
  for (const r of rows) {
    const rec = records.get(r.userId)!;
    if (r.type === "COMPLETED_RIDE") rec.rides = r._count._all;
    if (r.type === "NO_SHOW") rec.noShows = r._count._all;
    if (r.type === "UNPAID_SHARE") rec.unpaid = r._count._all;
  }
  return records;
}

/** "3 rides · 0 no-shows · 1 unpaid", or "New rider" for someone with no history. */
export function trackRecordLabel(rec: TrackRecord | undefined): string {
  if (!rec || (rec.rides === 0 && rec.noShows === 0 && rec.unpaid === 0)) return "New rider";
  const parts = [`${rec.rides} ride${rec.rides === 1 ? "" : "s"}`];
  parts.push(rec.noShows ? `${rec.noShows} no-show${rec.noShows === 1 ? "" : "s"}` : "0 no-shows");
  parts.push(rec.unpaid ? `${rec.unpaid} unpaid` : "0 unpaid");
  return parts.join(" · ");
}

/** Has this student got an unpaid share the booker hasn't marked as settled? */
export async function hasUnsettledShare(userId: string): Promise<boolean> {
  const count = await prisma.poolMember.count({ where: { userId, paymentFlaggedAt: { not: null }, paymentConfirmedAt: null } });
  return count > 0;
}
