// Scheduled jobs: things that happen because time passed, not because
// someone clicked a button.
//
// They run in two ways (both are safe to repeat, so overlap is fine):
//   • /api/cron, called by a scheduler (Vercel Cron or cron-job.org), and
//   • at most every 5 minutes when someone uses the app (see kickScheduledJobs),
//     so everything also works in development with no scheduler.
import { after } from "next/server";
import { prisma } from "@/lib/db";
import { completeFinishedPools } from "@/lib/rides";
import { departureOf } from "@/lib/reliability";
import { formatTime } from "@/lib/time";
import { MINUTE, isRateLimited } from "@/lib/rate-limit";
import { notify, type NewNotification } from "@/lib/notify";

// Send the "your ride leaves soon" reminder this long before departure.
export const REMINDER_HOURS = 2;
// Late-night rides: ask "did you arrive safely?" this long after departure,
// if the rider hasn't checked in yet.
export const CHECKIN_NUDGE_MINUTES = 60;

const HOUR = 3600_000;

export type JobSummary = {
  notificationsSent: number; // new ones only: reminders already sent are skipped
  tripsExpired: number;
  alertsExpired: number;
};

export async function runScheduledJobs(now: Date = new Date()): Promise<JobSummary> {
  // 1. Close finished rides (completed or cancelled), for every school.
  const schools = await prisma.school.findMany({ where: { isActive: true }, select: { id: true, timezone: true } });
  for (const school of schools) await completeFinishedPools(school.id);
  const tzBySchool = new Map(schools.map((s) => [s.id, s.timezone]));

  // 2. Trips whose window passed without a pool → EXPIRED (used by analytics).
  const expired = await prisma.trip.updateMany({ where: { status: "OPEN", latestDeparture: { lt: now } }, data: { status: "EXPIRED" } });

  // 3. Ride alerts for days that are over → inactive.
  const alerts = await prisma.waitlistRequest.updateMany({
    where: { isActive: true, date: { lt: new Date(now.getTime() - 24 * HOUR) } },
    data: { isActive: false },
  });

  const notifications: NewNotification[] = [];

  // 4. "Your ride leaves in 2 hours" for every rider in a pool of 2+.
  const soon = await prisma.pool.findMany({
    where: {
      status: { in: ["OPEN", "FULL", "BOOKED"] },
      windowStart: { lte: new Date(now.getTime() + REMINDER_HOURS * HOUR) },
      windowEnd: { gte: now },
    },
    include: { members: { where: { status: "APPROVED" }, select: { userId: true } } },
  });
  for (const pool of soon) {
    const departure = departureOf(pool);
    const untilDeparture = departure.getTime() - now.getTime();
    if (pool.members.length < 2 || untilDeparture <= 0 || untilDeparture > REMINDER_HOURS * HOUR) continue;
    const tz = tzBySchool.get(pool.schoolId) ?? "America/Los_Angeles";
    const where = pool.pickupSpot ? `Pickup: ${pool.pickupSpot}.` : "No pickup spot yet: agree on one in the pool chat.";
    for (const m of pool.members) {
      const booking =
        m.userId === pool.bookerId && pool.status !== "BOOKED" ? " You're booking: tap Book it once everyone is ready." : "";
      notifications.push({
        userId: m.userId,
        type: "DEPARTURE_REMINDER",
        title: `Your ride to ${pool.placeName} leaves at ${formatTime(departure, tz)}`,
        body: `${where}${booking}`,
        url: `/pools/${pool.id}`,
        dedupeKey: `reminder:${pool.id}:${m.userId}`,
      });
    }
  }

  // 5. Late-night rides: "Did you get there safely?" if no arrival check-in.
  const lateNight = await prisma.pool.findMany({
    where: {
      needsSafeRideCheckin: true,
      status: { in: ["OPEN", "FULL", "BOOKED", "COMPLETED"] },
      windowStart: { lte: new Date(now.getTime() - CHECKIN_NUDGE_MINUTES * 60_000) },
      windowEnd: { gte: new Date(now.getTime() - 12 * HOUR) },
    },
    include: { members: { where: { status: "APPROVED", arrivedAt: null, noShowAt: null }, select: { userId: true } } },
  });
  for (const pool of lateNight) {
    const due = departureOf(pool).getTime() + CHECKIN_NUDGE_MINUTES * 60_000;
    if (now.getTime() < due) continue;
    for (const m of pool.members) {
      notifications.push({
        userId: m.userId,
        type: "SAFE_RIDE_CHECKIN",
        title: "🌙 Did you get there safely?",
        body: `Tap "I arrived safely" for your ride to ${pool.placeName} so your pool knows you're OK.`,
        url: `/pools/${pool.id}#safety`,
        dedupeKey: `checkin:${pool.id}:${m.userId}`,
      });
    }
  }

  // 6. Finished rides: "How was your ride?" (only if they haven't rated yet).
  const finished = await prisma.pool.findMany({
    where: { status: "COMPLETED", completedAt: { gte: new Date(now.getTime() - 48 * HOUR) } },
    include: { members: { where: { status: "APPROVED" }, select: { userId: true } }, ratings: { select: { raterId: true } } },
  });
  for (const pool of finished) {
    const rated = new Set(pool.ratings.map((r) => r.raterId));
    for (const m of pool.members) {
      if (rated.has(m.userId)) continue;
      notifications.push({
        userId: m.userId,
        type: "POOL_UPDATED",
        title: `How was your ride to ${pool.placeName}?`,
        body: "Tell us if you'd ride with them again. It takes 5 seconds, and only totals are shown.",
        url: `/pools/${pool.id}#rate`,
        dedupeKey: `rate:${pool.id}:${m.userId}`,
      });
    }
  }

  const notificationsSent = await notify(notifications);

  // 7. Housekeeping: old rate-limit rows aren't needed after a day.
  await prisma.rateLimitHit.deleteMany({ where: { createdAt: { lt: new Date(now.getTime() - 48 * HOUR) } } });

  return { notificationsSent, tripsExpired: expired.count, alertsExpired: alerts.count };
}

/**
 * Runs the scheduled jobs in the background, at most once every 5 minutes
 * across the whole app. Called from the page layout, so the jobs keep running
 * even without a scheduler (e.g. during development).
 */
export function kickScheduledJobs() {
  after(async () => {
    try {
      if (await isRateLimited("scheduled-jobs", 1, 5 * MINUTE)) return;
      await runScheduledJobs();
    } catch (error) {
      console.error("Scheduled jobs failed:", (error as Error).message);
    }
  });
}
