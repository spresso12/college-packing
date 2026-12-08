// After the ride: closing finished pools, ratings, and the share-status link.
import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/db";
import { recordReliability } from "@/lib/reliability";

// A pool counts as finished this long after its departure window ends.
export const COMPLETE_AFTER_HOURS = 3;
// Riders can rate each other for this many days after the ride.
export const RATING_DAYS = 14;
// A share-status link keeps working this long after the departure window.
export const SHARE_LINK_HOURS = 12;

/**
 * Closes pools whose ride is over. Pools with 2+ riders become COMPLETED and
 * each rider who showed up gets +2 reliability; pools that never filled are
 * CANCELLED. Called when someone opens "My trips" or a pool page, so no
 * background job is needed yet (a scheduled job comes with Milestone 6).
 */
export async function completeFinishedPools(schoolId: string) {
  const cutoff = new Date(Date.now() - COMPLETE_AFTER_HOURS * 3600_000);
  const finished = await prisma.pool.findMany({
    where: { schoolId, status: { in: ["OPEN", "FULL", "BOOKED"] }, windowEnd: { lt: cutoff } },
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

/** "Would ride again" counts for a list of users: userId -> { yes, total }. */
export async function rideAgainStats(userIds: string[]) {
  const rows = await prisma.rating.groupBy({
    by: ["rateeId", "wouldRideAgain"],
    where: { rateeId: { in: userIds } },
    _count: { _all: true },
  });
  const stats = new Map<string, { yes: number; total: number }>();
  for (const r of rows) {
    const s = stats.get(r.rateeId) ?? { yes: 0, total: 0 };
    s.total += r._count._all;
    if (r.wouldRideAgain) s.yes += r._count._all;
    stats.set(r.rateeId, s);
  }
  return stats;
}

/** "👍 4 of 5 would ride again", or null if nobody has rated them yet. */
export function rideAgainLabel(stat: { yes: number; total: number } | undefined): string | null {
  if (!stat || stat.total === 0) return null;
  return `👍 ${stat.yes} of ${stat.total} would ride again`;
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
