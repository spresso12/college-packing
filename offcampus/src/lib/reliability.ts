// Reliability score: 0–100, starts at 100. Other students see it next to your
// name ("Maya 98/100"), or "Reliability: New rider" until you've finished a ride.
//
// Only someone who actually rode with you can lower it. They pick what
// happened (never a number); the app applies a fixed amount:
//   Reported as late by another rider .......... −20
//   Reported as a no-show by another rider ..... −50
//   Booker reports you never paid your share ... −100 (restored if they confirm later)
//   Finish a ride ............................... +2  (helps you recover)
// Rude or unsafe behavior goes to moderators as a report: it doesn't change
// the score (it isn't about reliability), but they can suspend the account.
//   Leaving a ride 3+ hours before .............. free
//   Leaving a ride less than 3 hours before ..... −10
//   ...because your flight back is delayed ...... free, 2 times every 90 days
//
// Pure rules at the top (tested in reliability.test.ts), database helper below.
import type { Prisma, PrismaClient, ReliabilityEventType } from "@prisma/client";

type Db = PrismaClient | Prisma.TransactionClient;

export const FREE_CANCEL_HOURS = 3;

export const RELIABILITY_DELTAS: Record<ReliabilityEventType, number> = {
  ON_TIME_CANCEL: 0,
  // Leaving a ride less than 3 hours before it leaves: the others may not find
  // another ride in time. (A delayed flight coming back is excused: see cancelType.)
  LATE_CANCEL: -10,
  NO_SHOW: -50,
  UNPAID_SHARE: -100,
  LATE_ARRIVAL: -20,
  // A delayed flight let someone off a late cancel. Free, but it counts toward
  // the limit below, so "my flight is delayed" can't become a free pass.
  FLIGHT_DELAY_EXCUSED: 0,
  COMPLETED_RIDE: 2,
};

/** "My flight is delayed" lets you off a late cancel this many times... */
export const FLIGHT_DELAY_FREE_TIMES = 2;
/** ...in this many days. After that, a late leave costs points like any other. */
export const FLIGHT_DELAY_WINDOW_DAYS = 90;

/** When the pool actually leaves: the agreed pickup time, or the start of the shared window. */
export function departureOf(pool: { pickupTime: Date | null; windowStart: Date }): Date {
  return pool.pickupTime ?? pool.windowStart;
}

/** Leaving less than 3 hours before departure (or after it) is a late cancel. */
export function isLateCancel(departure: Date, now: Date = new Date()): boolean {
  return departure.getTime() - now.getTime() < FREE_CANCEL_HOURS * 3600_000;
}

/**
 * What leaving a pool costs:
 *   3+ hours before it leaves ........ free (ON_TIME_CANCEL)
 *   less than 3 hours before ......... -10 (LATE_CANCEL)
 *   `excused` (a delayed flight, on a ride back from the airport) .. free
 *     (logged as FLIGHT_DELAY_EXCUSED when it saved points, which counts
 *     toward the 2-every-90-days limit; 3+ hours ahead it's free anyway)
 * Leaving a "pool of one" (nobody else approved yet) is always free, because
 * nobody is left stranded. Not showing up at all is a no-show (-50) instead.
 */
export function cancelType(opts: {
  othersInPool: number;
  departure: Date;
  now?: Date;
  excused?: boolean;
}): "ON_TIME_CANCEL" | "LATE_CANCEL" | "FLIGHT_DELAY_EXCUSED" | null {
  if (opts.othersInPool === 0) return null;
  if (!isLateCancel(opts.departure, opts.now)) return "ON_TIME_CANCEL";
  return opts.excused ? "FLIGHT_DELAY_EXCUSED" : "LATE_CANCEL";
}

/** Keeps a score between 0 and 100. */
export function clampScore(score: number): number {
  return Math.max(0, Math.min(100, Math.round(score)));
}

/**
 * The score to show next to someone's name, or null for "Reliability: New rider"
 * (no finished rides yet and nobody has reported them).
 */
export function shownScore(user: { reliabilityScore: number; completedRides: number }): number | null {
  return user.completedRides === 0 && user.reliabilityScore >= 100 ? null : user.reliabilityScore;
}

/** How many free "my flight is delayed" leaves this person has left right now. */
export async function freeFlightDelaysLeft(db: Db, userId: string, now: Date = new Date()): Promise<number> {
  const since = new Date(now.getTime() - FLIGHT_DELAY_WINDOW_DAYS * 24 * 3600_000);
  const used = await db.reliabilityEvent.count({ where: { userId, type: "FLIGHT_DELAY_EXCUSED", createdAt: { gte: since } } });
  return Math.max(0, FLIGHT_DELAY_FREE_TIMES - used);
}

/** Logs a reliability event and updates the user's score. */
export async function recordReliability(db: Db, userId: string, poolId: string | null, type: ReliabilityEventType) {
  const delta = RELIABILITY_DELTAS[type];
  await db.reliabilityEvent.create({ data: { userId, poolId, type, delta } });
  if (type === "COMPLETED_RIDE") await db.user.update({ where: { id: userId }, data: { completedRides: { increment: 1 } } });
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

// Two no-shows, or two unpaid shares, within this many days sends the account
// to a moderator (status FLAGGED). The student can still use the app.
export const REPEAT_WINDOW_DAYS = 90;
export const REPEAT_LIMIT = 2;

/**
 * After a no-show or unpaid flag: if this is their 2nd in 90 days, flag the
 * account for a moderator. Returns true if it flagged them.
 */
export async function flagIfRepeated(db: Db, userId: string, type: "NO_SHOW" | "UNPAID_SHARE"): Promise<boolean> {
  const since = new Date(Date.now() - REPEAT_WINDOW_DAYS * 86_400_000);
  const count = await db.reliabilityEvent.count({ where: { userId, type, createdAt: { gte: since } } });
  if (count < REPEAT_LIMIT) return false;
  const what = type === "NO_SHOW" ? "no-shows" : "unpaid shares";
  await db.user.updateMany({
    where: { id: userId, status: "ACTIVE" },
    data: { status: "FLAGGED", flagReason: `${count} ${what} in the last ${REPEAT_WINDOW_DAYS} days` },
  });
  return true;
}
