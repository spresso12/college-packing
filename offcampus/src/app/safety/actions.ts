"use server";
// Blocking and reporting.
//
// Blocking: the two people never see each other's trips or pools again. If
// they're in a pool together, the person who blocks leaves it (no penalty).
// The blocked person isn't told.
//
// Reporting: only about reliability (didn't show up, was late, didn't pay).
// It changes their score and goes to the moderator queue at /admin/reports.
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireProfile } from "@/lib/session";
import { ACTIVE_POOL_STATUSES, syncPool } from "@/lib/pools";
import { postSystemMessage } from "@/lib/chat";
import { DAY, isRateLimited } from "@/lib/rate-limit";
import { departureOf, flagIfRepeated, recordReliability } from "@/lib/reliability";
import { RATING_DAYS, reportWindowOpen } from "@/lib/rides";
import { REPORT_CHOICES, REPORT_TYPES, reportModeFor, type ReportType } from "@/lib/report-rules";

/** Blocks a user. */
async function block(blockerId: string, blockerName: string, blockedId: string) {
  await prisma.$transaction(async (tx) => {
    await tx.block.upsert({
      where: { blockerId_blockedId: { blockerId, blockedId } },
      update: {},
      create: { blockerId, blockedId },
    });

    // Live pools that both of us are in or asking to join.
    const shared = await tx.pool.findMany({
      where: {
        status: { in: [...ACTIVE_POOL_STATUSES] },
        AND: [
          { members: { some: { userId: blockerId, status: { in: ["APPROVED", "REQUESTED"] } } } },
          { members: { some: { userId: blockedId, status: { in: ["APPROVED", "REQUESTED"] } } } },
        ],
      },
      include: { members: { where: { userId: { in: [blockerId, blockedId] } } } },
    });

    for (const pool of shared) {
      const mine = pool.members.find((m) => m.userId === blockerId)!;
      const theirs = pool.members.find((m) => m.userId === blockedId)!;
      if (theirs.status === "REQUESTED") {
        // They were asking to join my pool: close their request.
        await tx.poolMember.update({ where: { id: theirs.id }, data: { status: "DECLINED" } });
      } else if (mine.status === "REQUESTED") {
        await tx.poolMember.update({ where: { id: mine.id }, data: { status: "WITHDRAWN" } });
      } else {
        // Both riding: I leave, free of charge. My trip goes back on the board.
        await tx.poolMember.update({ where: { id: mine.id }, data: { status: "LEFT", leftAt: new Date() } });
        if (mine.tripId) {
          await tx.trip.updateMany({ where: { id: mine.tripId, status: "POOLED" }, data: { status: "OPEN" } });
        }
        await postSystemMessage(tx, pool.id, blockerId, `${blockerName} left the pool`);
        await syncPool(tx, pool.id);
      }
    }
  });
}

/** "Block <name>" button. */
export async function blockUser(formData: FormData) {
  const user = await requireProfile();
  const blockedId = String(formData.get("userId") ?? "");
  const target = await prisma.user.findFirst({ where: { id: blockedId, schoolId: user.schoolId }, select: { id: true } });
  if (!target || target.id === user.id) redirect("/board");
  await block(user.id, user.firstName ?? "Someone", target.id);
  redirect("/board?blocked=1");
}

/** Unblock from the profile page. */
export async function unblockUser(formData: FormData) {
  const user = await requireProfile();
  const blockedId = String(formData.get("userId") ?? "");
  await prisma.block.deleteMany({ where: { blockerId: user.id, blockedId } });
  redirect("/profile?unblocked=1#blocked");
}

export type ReportState = { error?: string } | undefined;

/**
 * The review form at /report (see lib/report-rules.ts for the choices):
 *   - someone you rode with, once the ride's leave time has passed
 *   - someone who left the ride you're in (not for a changed flight)
 * You can review each person once per ride, with one choice. Each choice
 * counts once per person per ride, however many people pick it.
 * The person isn't told who reviewed them or how many points it cost.
 * Moderators see every report and can undo a wrong one.
 */
export async function submitReport(_prev: ReportState, formData: FormData): Promise<ReportState> {
  const user = await requireProfile();
  const type = String(formData.get("reason") ?? "") as ReportType;
  const comment = String(formData.get("details") ?? "").trim();
  const targetUserId = String(formData.get("userId") ?? "");
  const poolId = String(formData.get("poolId") ?? "");

  if (!(type in REPORT_TYPES)) return { error: "Choose what happened." };
  if (comment.length > 500) return { error: "Keep the comment under 500 characters." };

  const pool = await prisma.pool.findFirst({
    where: { id: poolId, schoolId: user.schoolId },
    select: {
      id: true,
      pickupTime: true,
      windowStart: true,
      completedAt: true,
      members: { where: { userId: { in: [user.id, targetUserId] }, status: { in: ["APPROVED", "LEFT"] } } },
    },
  });
  const me = pool?.members.find((m) => m.userId === user.id);
  const target = targetUserId === user.id ? undefined : pool?.members.find((m) => m.userId === targetUserId);
  const mode = reportModeFor(me, target);
  if (!pool || !target || !mode || !REPORT_CHOICES[mode].includes(type)) {
    return { error: "You can only review someone you were in a ride with." };
  }
  // Riding together: only once the leave time has passed. Leaving: right away.
  if (mode === "rode" && departureOf(pool) > new Date()) return { error: "You can review them once the ride's leave time has passed." };
  if (!reportWindowOpen(mode === "left" ? target.leftAt : pool.completedAt)) return { error: `Reviews close ${RATING_DAYS} days after the ride.` };
  if (await isRateLimited(`report:${user.id}`, 10, DAY)) return { error: "You've sent a lot of reviews today. Try again tomorrow." };

  const kind = REPORT_TYPES[type];
  // One review per person per ride.
  const mine = await prisma.report.count({ where: { reporterId: user.id, targetUserId: target.userId, poolId: pool.id } });
  if (mine > 0) return { error: "You've already reviewed them for this ride." };
  // Already counted (by me or anyone else in the ride)? Then nothing changes.
  if (target.noShowAt) return { error: "Someone already said they never showed up for this ride." };
  if (type === "no_show" && (target.atMeetingSpotAt || target.pickupConfirmedAt)) {
    return { error: "They tapped “I've arrived” for this ride, so they did show up. You can pick “Was late” instead." };
  }
  if (type !== "no_show") {
    const already = await prisma.reliabilityEvent.count({ where: { userId: target.userId, poolId: pool.id, type: kind.event } });
    if (already > 0) return { error: "Someone in your ride already picked that one for them." };
  }

  await prisma.$transaction(async (tx) => {
    if (type === "no_show") await tx.poolMember.update({ where: { id: target.id }, data: { noShowAt: new Date() } });
    await recordReliability(tx, target.userId, pool.id, kind.event);
    if (kind.event === "NO_SHOW" || kind.event === "UNPAID_SHARE") await flagIfRepeated(tx, target.userId, kind.event);
    // Moderators see it (and the comment), so a wrong report can be undone.
    await tx.report.create({
      data: {
        schoolId: user.schoolId,
        reporterId: user.id,
        targetUserId: target.userId,
        poolId: pool.id,
        reason: kind.reason,
        details: comment ? `${kind.label}. ${comment}` : `${kind.label}.`,
      },
    });
  });
  redirect("/report/thanks");
}
