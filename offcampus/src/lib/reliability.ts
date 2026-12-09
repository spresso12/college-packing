// Reliability score: 0–100. Everyone starts at 100 and it can only go down.
// Other students see it next to your name ("Maya · Reliability score: 98/100");
// until your first finished ride it also says "New rider".
//
// Only someone who was in the ride with you can lower it, by reviewing you on
// /report. They pick one thing that happened (never a number) and the app
// applies a fixed amount (the choices are in lib/report-rules.ts):
//   Never showed up ............................. −50
//   Was late .................................... −20
//   Didn't pay their share ...................... −100 (score goes to 0)
//   Stopped answering messages .................. −10
//   Left at the last minute ..................... −10
//   Left while we were already waiting .......... −20
// Leaving a ride never lowers the score by itself: the riders who were left
// behind decide (see the "left" email in pools/actions.ts). A changed or
// delayed flight can't be reviewed at all. Nobody is told the amounts.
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
  LEFT_WHILE_WAITING: -20,
  NO_REPLY: -10,
  // Still logged (it counts finished rides, which ends "New rider"), but it
  // no longer adds points: scores only go down.
  COMPLETED_RIDE: 0,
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
 * The score to show next to someone's name, or null for a new rider who still
 * has the full 100 (shown as "100/100" with a "New rider" tag).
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
