// Scheduled jobs: things that happen because time passed, not because
// someone clicked a button.
//
// They run in three ways (all safe to repeat, so overlap is fine):
//   • /api/tick, called every 5 minutes by GitHub Actions
//     (.github/workflows/tick.yml), so the 30-minute reminder goes out on time,
//   • /api/cron, called by a scheduler (Vercel Cron, once a day), and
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
// And a last one this long before: "Your ride leaves in 30 minutes".
export const FINAL_REMINDER_MINUTES = 30;

const HOUR = 3600_000;

// "Just landed?" goes out from a bit before landing time to a bit after.
export const LANDED_BEFORE_MINUTES = 10;
export const LANDED_AFTER_MINUTES = 30;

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

    // 30 minutes (or less) to go: the last reminder, sent to everyone in the pool.
    if (untilDeparture <= FINAL_REMINDER_MINUTES * MINUTE) {
      for (const m of pool.members) {
        notifications.push({
          userId: m.userId,
          type: "DEPARTURE_REMINDER",
          title: `Your ride to ${pool.placeName} leaves in ${Math.max(1, Math.round(untilDeparture / MINUTE))} minutes (${formatTime(departure, tz)})`,
          body: `${where} Head to the meeting spot now and tap "I'm here" when you arrive.`,
          url: `/pools/${pool.id}`,
          dedupeKey: `reminder30:${pool.id}:${m.userId}`,
        });
      }
      continue; // too late for the 2-hour reminder: just send this one
    }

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

  // 5. "Just landed?" Students who posted a ride BACK from an airport and
  //    haven't matched yet: around their landing time, point them to Near me
  //    to find students at the airport heading back right now.
  //    (Uses the flight time if they gave one, otherwise when their window opens.)
  const landing = await prisma.trip.findMany({
    where: {
      direction: "TO_CAMPUS",
      status: "OPEN",
      hotspot: { category: "AIRPORT" },
      liveLook: null, // already looking on Near me
      latestDeparture: { gte: now },
      OR: [
        { flightTime: { gte: new Date(now.getTime() - LANDED_AFTER_MINUTES * MINUTE), lte: new Date(now.getTime() + LANDED_BEFORE_MINUTES * MINUTE) } },
        {
          flightTime: null,
          earliestDeparture: { gte: new Date(now.getTime() - LANDED_AFTER_MINUTES * MINUTE), lte: new Date(now.getTime() + LANDED_BEFORE_MINUTES * MINUTE) },
        },
      ],
    },
    select: { id: true, userId: true, placeName: true },
    take: 500,
  });
  for (const trip of landing) {
    notifications.push({
      userId: trip.userId,
      type: "MATCH_FOUND",
      title: `Just landed at ${trip.placeName}?`,
      body: "See if other students from your school are at the airport heading back right now, and ride together.",
      url: "/nearby",
      dedupeKey: `landed:${trip.id}`,
    });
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
