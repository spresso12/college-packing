"use server";
// Blocking and reporting.
//
// Blocking: the two people never see each other's trips or pools again. If
// they're in a pool together, the person who blocks leaves it (no penalty:
// safety comes first). The blocked person isn't told.
//
// Reporting: goes to the moderator queue at /admin/reports.
import { redirect } from "next/navigation";
import type { ReportReason } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireProfile } from "@/lib/session";
import { ACTIVE_POOL_STATUSES, syncPool } from "@/lib/pools";
import { postSystemMessage } from "@/lib/chat";
import { DAY, isRateLimited } from "@/lib/rate-limit";

const REASONS: ReportReason[] = ["SAFETY", "HARASSMENT", "NO_SHOW", "FAKE_ACCOUNT", "PAYMENT", "SPAM", "OTHER"];

/** Blocks a user. Also used by the report form's "Also block" box. */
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

/** The report form at /report. */
export async function submitReport(_prev: ReportState, formData: FormData): Promise<ReportState> {
  const user = await requireProfile();
  const reason = String(formData.get("reason") ?? "") as ReportReason;
  const details = String(formData.get("details") ?? "").trim();
  const targetUserId = String(formData.get("userId") ?? "") || null;
  const poolId = String(formData.get("poolId") ?? "") || null;
  const messageId = String(formData.get("messageId") ?? "") || null;

  if (!REASONS.includes(reason)) return { error: "Choose what happened." };
  if (details.length > 1000) return { error: "Keep the details under 1,000 characters." };
  if (!targetUserId && !messageId) return { error: "Something went wrong. Go back and try again." };

  // Everything reported must belong to my school.
  if (targetUserId && !(await prisma.user.findFirst({ where: { id: targetUserId, schoolId: user.schoolId } }))) {
    return { error: "That person isn't available." };
  }
  const message = messageId
    ? await prisma.message.findFirst({ where: { id: messageId, pool: { schoolId: user.schoolId } } })
    : null;
  if (messageId && !message) return { error: "That message isn't available." };

  if (await isRateLimited(`report:${user.id}`, 10, DAY)) {
    return { error: "You've sent a lot of reports today. If you're in danger, call 911." };
  }

  const reportedUser = targetUserId ?? message?.senderId ?? null;
  await prisma.report.create({
    data: {
      schoolId: user.schoolId,
      reporterId: user.id,
      targetUserId: reportedUser,
      poolId: poolId ?? message?.poolId ?? null,
      messageId: message?.id ?? null,
      reason,
      details: details || null,
    },
  });
  // Safety and harassment reports put the account in front of a moderator.
  if (reportedUser && (reason === "SAFETY" || reason === "HARASSMENT")) {
    await prisma.user.updateMany({ where: { id: reportedUser, status: "ACTIVE" }, data: { status: "FLAGGED", flagReason: `Reported: ${reason.toLowerCase()}` } });
  }

  if (formData.get("alsoBlock") === "on" && reportedUser && reportedUser !== user.id) {
    await block(user.id, user.firstName ?? "Someone", reportedUser);
  }
  redirect("/report/thanks");
}
