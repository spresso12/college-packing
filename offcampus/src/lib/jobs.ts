// Scheduled jobs: things that happen because time passed, not because
// someone clicked a button.
//
// They run in three ways (all safe to repeat, so overlap is fine):
//   • /api/tick, called every 5 minutes by GitHub Actions
//     (.github/workflows/tick.yml), so the 30-minute reminder goes out on time,
//   • /api/cron, called by a scheduler (Vercel Cron, once a day), and
//   • at most every 5 minutes when someone uses the app (see kickScheduledJobs),
//     so everything also works in development with no scheduler.
import { MEET_THEN_CALL } from "@/lib/meetup";
import { after } from "next/server";
import { prisma } from "@/lib/db";
import { completeFinishedPools } from "@/lib/rides";
import { departureOf } from "@/lib/reliability";
import { formatTime } from "@/lib/time";
import { MINUTE, isRateLimited } from "@/lib/rate-limit";
import { notify, type NewNotification } from "@/lib/notify";
import { joinClosesAt } from "@/lib/pools";

// Send the "your ride leaves soon" reminder this long before departure.
export const REMINDER_HOURS = 2;
// And a last one this long before: "Your ride leaves in 30 minutes".
export const FINAL_REMINDER_MINUTES = 30;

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

    // 30 minutes (or less) to go: the last reminder, sent to everyone in the pool.
    if (untilDeparture <= FINAL_REMINDER_MINUTES * MINUTE) {
      for (const m of pool.members) {
        notifications.push({
          userId: m.userId,
          type: "DEPARTURE_REMINDER",
          title: `Your ride to ${pool.placeName} leaves in ${Math.max(1, Math.round(untilDeparture / MINUTE))} minutes (${formatTime(departure, tz)})`,
          body: `${where} Head to the meeting spot now and tap "I've arrived" when you get there. Once everyone is there, one of you calls an Uber or Lyft.`,
          url: `/pools/${pool.id}`,
          dedupeKey: `reminder30:${pool.id}:${m.userId}`,
        });
      }
      continue; // too late for the 2-hour reminder: just send this one
    }

    for (const m of pool.members) {
      notifications.push({
        userId: m.userId,
        type: "DEPARTURE_REMINDER",
        title: `Your ride to ${pool.placeName} leaves at ${formatTime(departure, tz)}`,
        body: `${where} ${MEET_THEN_CALL}`,
        url: `/pools/${pool.id}`,
        dedupeKey: `reminder:${pool.id}:${m.userId}`,
      });
    }
  }

  // 6. Finished rides: one short note to everyone. Went well? Nothing to do.
  //    A problem? The link opens "There was a problem" on the ride page
  //    (report someone who didn't show up, was late or didn't pay). Nobody has to rate.
  const finished = await prisma.pool.findMany({
    where: { status: "COMPLETED", completedAt: { gte: new Date(now.getTime() - 48 * HOUR) } },
    include: { members: { where: { status: "APPROVED" }, select: { userId: true } } },
  });
  for (const pool of finished) {
    if (pool.members.length < 2) continue;
    for (const m of pool.members) {
      notifications.push({
        userId: m.userId,
        type: "POOL_UPDATED",
        title: `Your ride to ${pool.placeName} is done`,
        body: "If it went well, no need to reply. If there was a problem (someone was late, didn't show up or didn't pay), tell us here.",
        url: `/pools/${pool.id}#rate`,
        dedupeKey: `done:${pool.id}:${m.userId}`, // sent once
      });
    }
  }

  // 6. Join requests nobody has answered yet: remind the organizer, once.
  //    After an hour of waiting, or sooner (after 10 minutes) when the pool
  //    closes within 45 minutes. If nobody ever answers, the request closes on
  //    its own at the pool's leave time (closeDepartedPools in lib/rides.ts).
  const waitingRequests = await prisma.poolMember.findMany({
    where: { status: "REQUESTED", joinedAt: { lte: new Date(now.getTime() - 10 * MINUTE) }, pool: { status: { in: ["OPEN", "FULL"] } } },
    select: {
      id: true,
      joinedAt: true,
      user: { select: { firstName: true } },
      pool: { select: { id: true, creatorId: true, placeName: true, pickupTime: true, windowEnd: true } },
    },
    take: 200,
  });
  for (const r of waitingRequests) {
    const closesIn = joinClosesAt(r.pool).getTime() - now.getTime();
    if (closesIn <= 0) continue; // already closing
    const waited = now.getTime() - r.joinedAt.getTime();
    if (waited < HOUR && closesIn > 45 * MINUTE) continue; // not yet
    notifications.push({
      userId: r.pool.creatorId,
      type: "JOIN_REQUEST",
      title: `${r.user.firstName ?? "Someone"} is still waiting to hear from you`,
      body: `They asked to join your pool to ${r.pool.placeName}. Accept or decline so they can make plans.`,
      url: `/pools/${r.pool.id}`,
      dedupeKey: `request-reminder:${r.id}`, // once per request
    });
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
