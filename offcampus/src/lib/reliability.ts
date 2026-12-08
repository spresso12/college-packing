// Reliability score: 0–100, starts at 100. Other students see it when deciding
// whether to ride with someone.
//
//   Leave a pool 3+ hours before pickup ........ free (logged, no change)
//   Leave a pool less than 3 hours before ...... −10  (late cancel)
//   Reported as a no-show by another rider ..... −20
//   Booker reports you never paid your share ... −15  (restored if they confirm later)
//   Finish a ride ............................... +2  (helps you recover)
//
// Pure rules at the top (tested in reliability.test.ts), database helper below.
import type { Prisma, PrismaClient, ReliabilityEventType } from "@prisma/client";

type Db = PrismaClient | Prisma.TransactionClient;

export const FREE_CANCEL_HOURS = 3;

export const RELIABILITY_DELTAS: Record<ReliabilityEventType, number> = {
  ON_TIME_CANCEL: 0,
  LATE_CANCEL: -10,
  NO_SHOW: -20,
  UNPAID_SHARE: -15,
  COMPLETED_RIDE: 2,
};

/** When the pool actually leaves: the agreed pickup time, or the start of the shared window. */
export function departureOf(pool: { pickupTime: Date | null; windowStart: Date }): Date {
  return pool.pickupTime ?? pool.windowStart;
}

/** Leaving less than 3 hours before departure (or after it) is a late cancel. */
export function isLateCancel(departure: Date, now: Date = new Date()): boolean {
  return departure.getTime() - now.getTime() < FREE_CANCEL_HOURS * 3600_000;
}

/**
 * What leaving a pool costs. Leaving a "pool of one" (nobody else approved
 * yet) is always free, because nobody is left stranded.
 */
export function cancelType(opts: { othersInPool: number; departure: Date; now?: Date }): "ON_TIME_CANCEL" | "LATE_CANCEL" | null {
  if (opts.othersInPool === 0) return null;
  return isLateCancel(opts.departure, opts.now) ? "LATE_CANCEL" : "ON_TIME_CANCEL";
}

/** Keeps a score between 0 and 100. */
export function clampScore(score: number): number {
  return Math.max(0, Math.min(100, Math.round(score)));
}

/** "Reliable", "Mostly reliable", ... for showing next to the number. */
export function reliabilityLabel(score: number): string {
  if (score >= 90) return "Reliable";
  if (score >= 75) return "Mostly reliable";
  if (score >= 50) return "Some late cancels";
  return "Often cancels";
}

/** Logs a reliability event and updates the user's score. */
export async function recordReliability(db: Db, userId: string, poolId: string | null, type: ReliabilityEventType) {
  const delta = RELIABILITY_DELTAS[type];
  await db.reliabilityEvent.create({ data: { userId, poolId, type, delta } });
  if (delta !== 0) {
    const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { reliabilityScore: true } });
    await db.user.update({ where: { id: userId }, data: { reliabilityScore: clampScore(user.reliabilityScore + delta) } });
  }
}

/** Undoes reliability events (e.g. a no-show report an admin decided was wrong). */
export async function undoReliability(db: Db, eventIds: string[]) {
  const events = await db.reliabilityEvent.findMany({ where: { id: { in: eventIds } } });
  for (const e of events) {
    const user = await db.user.findUniqueOrThrow({ where: { id: e.userId }, select: { reliabilityScore: true } });
    await db.user.update({ where: { id: e.userId }, data: { reliabilityScore: clampScore(user.reliabilityScore - e.delta) } });
  }
  await db.reliabilityEvent.deleteMany({ where: { id: { in: events.map((e) => e.id) } } });
}
