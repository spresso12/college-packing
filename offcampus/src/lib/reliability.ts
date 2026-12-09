// Reliability score: 0–100, starts at 100. Other students see it next to your
// name ("Maya 98/100"), or "Reliability: New rider" until you've finished a ride.
//
// Only someone who actually rode with you can lower it, by reporting you on
// /report after the ride. They pick what happened (never a number); the app
// applies a fixed amount:
//   Reported as late ............................ −20
//   Reported as not showing up .................. −50
//   Reported as not paying your share ........... −100 (score goes to 0)
//   Reported as leaving at the last minute ...... −10 (by the riders still in the ride)
//   Finish a ride ............................... +2  (helps you recover)
// Leaving a ride never lowers the score by itself: the riders who were left
// behind decide (see the "left" email in pools/actions.ts). The person is
// never told how many points.
//
// Pure rules at the top (tested in reliability.test.ts), database helper below.
import type { Prisma, PrismaClient, ReliabilityEventType } from "@prisma/client";

type Db = PrismaClient | Prisma.TransactionClient;

export const RELIABILITY_DELTAS: Record<ReliabilityEventType, number> = {
  ON_TIME_CANCEL: 0,
  // The riders still in the ride said this person left at the last minute.
  LATE_CANCEL: -10,
  NO_SHOW: -50,
  UNPAID_SHARE: -100,
  LATE_ARRIVAL: -20,
  // Old rule (no longer logged): a delayed flight let someone off a late cancel.
  FLIGHT_DELAY_EXCUSED: 0,
  COMPLETED_RIDE: 2,
};

/** When the pool actually leaves: the agreed pickup time, or the start of the shared window. */
export function departureOf(pool: { pickupTime: Date | null; windowStart: Date }): Date {
  return pool.pickupTime ?? pool.windowStart;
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
