"use server";
// Day-of-ride and after-ride actions: safe-ride check-ins, the share-status
// link, no-show reports and "would ride again" ratings.
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireProfile, type CurrentUser } from "@/lib/session";
import { postSystemMessage } from "@/lib/chat";
import { recordReliability } from "@/lib/reliability";
import { newShareToken, RATING_DAYS } from "@/lib/rides";

function back(poolId: string, hash = "", code?: string): never {
  redirect(`/pools/${poolId}${code ? `?error=${code}` : ""}${hash}`);
}

/** The pool and my approved membership in it. */
async function myMembership(user: CurrentUser, poolId: string) {
  const member = await prisma.poolMember.findFirst({
    where: { poolId, userId: user.id, status: "APPROVED", pool: { schoolId: user.schoolId } },
    include: { pool: true },
  });
  if (!member) redirect(`/pools/${poolId}`);
  return member;
}

/** Safe-ride check-in: "I've been picked up" / "I arrived safely". */
export async function checkIn(formData: FormData) {
  const user = await requireProfile();
  const poolId = String(formData.get("poolId") ?? "");
  const step = formData.get("step") === "arrived" ? "arrived" : "pickedUp";
  const member = await myMembership(user, poolId);
  if (!["OPEN", "FULL", "BOOKED", "COMPLETED"].includes(member.pool.status)) back(poolId);

  // Check-ins only make sense on the day: from 1 hour before the window.
  if (member.pool.windowStart.getTime() - Date.now() > 3600_000) back(poolId, "#safety", "checkin_early");

  await prisma.$transaction(async (tx) => {
    if (step === "pickedUp" && !member.pickupConfirmedAt) {
      await tx.poolMember.update({ where: { id: member.id }, data: { pickupConfirmedAt: new Date() } });
      await postSystemMessage(tx, poolId, user.id, `${user.firstName} checked in: picked up 🚗`);
    }
    if (step === "arrived" && !member.arrivedAt) {
      await tx.poolMember.update({
        where: { id: member.id },
        data: { arrivedAt: new Date(), pickupConfirmedAt: member.pickupConfirmedAt ?? new Date() },
      });
      await postSystemMessage(tx, poolId, user.id, `${user.firstName} checked in: arrived safely ✅`);
    }
  });
  back(poolId, "#safety");
}

/** Creates (or keeps) my secret share-status link for this pool. */
export async function startSharing(formData: FormData) {
  const user = await requireProfile();
  const poolId = String(formData.get("poolId") ?? "");
  const member = await myMembership(user, poolId);
  if (!member.shareToken) {
    await prisma.poolMember.update({ where: { id: member.id }, data: { shareToken: newShareToken() } });
  }
  back(poolId, "#safety");
}

/** Turns my share link off. Anyone who has it can't see anything any more. */
export async function stopSharing(formData: FormData) {
  const user = await requireProfile();
  const poolId = String(formData.get("poolId") ?? "");
  const member = await myMembership(user, poolId);
  await prisma.poolMember.update({ where: { id: member.id }, data: { shareToken: null } });
  back(poolId, "#safety");
}

/** Report that another rider never showed up (−20 reliability). Once the window has started. */
export async function reportNoShow(formData: FormData) {
  const user = await requireProfile();
  const poolId = String(formData.get("poolId") ?? "");
  const targetId = String(formData.get("memberId") ?? "");
  const me = await myMembership(user, poolId);
  if (me.pool.windowStart > new Date()) back(poolId, "#riders", "noshow_early");

  const target = await prisma.poolMember.findFirst({
    where: { id: targetId, poolId, status: "APPROVED", userId: { not: user.id } },
    include: { user: { select: { firstName: true } } },
  });
  if (!target) back(poolId, "#riders");
  if (target.noShowAt || target.pickupConfirmedAt) back(poolId, "#riders", target.pickupConfirmedAt ? "noshow_checked_in" : undefined);

  await prisma.$transaction(async (tx) => {
    await tx.poolMember.update({ where: { id: target.id }, data: { noShowAt: new Date() } });
    await recordReliability(tx, target.userId, poolId, "NO_SHOW");
    // Also put it in the moderator queue, so a wrong report can be undone.
    await tx.report.create({
      data: { schoolId: user.schoolId, reporterId: user.id, targetUserId: target.userId, poolId, reason: "NO_SHOW", details: "Reported from the pool page." },
    });
    await postSystemMessage(tx, poolId, user.id, `${user.firstName} reported that ${target.user.firstName} didn't show up`);
  });
  back(poolId, "#riders");
}

/** After a completed ride: would I ride with this person again? */
export async function rateRider(formData: FormData) {
  const user = await requireProfile();
  const poolId = String(formData.get("poolId") ?? "");
  const rateeId = String(formData.get("rateeId") ?? "");
  const wouldRideAgain = formData.get("value") === "yes";
  const me = await myMembership(user, poolId);
  if (me.pool.status !== "COMPLETED" || !me.pool.completedAt) back(poolId, "#rate");
  if (Date.now() - me.pool.completedAt.getTime() > RATING_DAYS * 86_400_000) back(poolId, "#rate", "rating_closed");

  const ratee = await prisma.poolMember.findFirst({ where: { poolId, userId: rateeId, status: "APPROVED" } });
  if (!ratee || rateeId === user.id) back(poolId, "#rate");

  await prisma.rating.upsert({
    where: { poolId_raterId_rateeId: { poolId, raterId: user.id, rateeId } },
    update: { wouldRideAgain },
    create: { poolId, raterId: user.id, rateeId, wouldRideAgain },
  });
  back(poolId, "#rate");
}
