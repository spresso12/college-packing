"use server";
// Day-of-ride and after-ride actions: meeting-spot check-ins ("I've arrived"),
// safe-ride check-ins, the share-status link and no-show reports.
// (There are no after-ride ratings: riders only report problems.)
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireProfile, type CurrentUser } from "@/lib/session";
import { postSystemMessage } from "@/lib/chat";
import { flagIfRepeated, recordReliability } from "@/lib/reliability";
import { newShareToken } from "@/lib/rides";
import { forMembers, queueNotifications } from "@/lib/notify";
import { FIND_ME_MAX, meetOpensAt } from "@/lib/meetup";

function back(poolId: string, hash = "", code?: string): never {
  redirect(`/pools/${poolId}${code ? `?error=${code}` : ""}${hash}`);
}


/**
 * Done: refresh the pool page in place. No redirect, so the page doesn't jump
 * back to the top and you stay where you clicked Save.
 */
function stay(poolId: string): void {
  revalidatePath(`/pools/${poolId}`);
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

/**
 * "I've arrived" at the meeting spot: posts it in the group chat and emails
 * the others. Riders meet in person first; once everyone is there, one of
 * them calls an Uber or Lyft. Opens 1 hour before the leave time. Send
 * step=undo to take it back ("I stepped away").
 */
export async function arriveAtSpot(formData: FormData) {
  const user = await requireProfile();
  const poolId = String(formData.get("poolId") ?? "");
  const undo = formData.get("step") === "undo";
  const member = await myMembership(user, poolId);
  const pool = member.pool;
  if (!["OPEN", "FULL", "BOOKED"].includes(pool.status)) return stay(poolId);
  if (Date.now() < meetOpensAt(pool).getTime()) back(poolId, "#meet", "not_here");

  if (undo) {
    if (member.atMeetingSpotAt) {
      await prisma.$transaction(async (tx) => {
        await tx.poolMember.update({ where: { id: member.id }, data: { atMeetingSpotAt: null } });
        await postSystemMessage(tx, poolId, user.id, `${user.firstName} stepped away from the meeting spot`);
      });
    }
    return stay(poolId);
  }
  if (member.atMeetingSpotAt) return stay(poolId);

  const { everyoneHere, memberIds } = await prisma.$transaction(async (tx) => {
    await tx.poolMember.update({ where: { id: member.id }, data: { atMeetingSpotAt: new Date() } });
    await postSystemMessage(tx, poolId, user.id, `${user.firstName} has arrived at the meeting spot`);
    const members = await tx.poolMember.findMany({ where: { poolId, status: "APPROVED" }, select: { userId: true, atMeetingSpotAt: true } });
    return { everyoneHere: members.length > 1 && members.every((m) => m.atMeetingSpotAt), memberIds: members.map((m) => m.userId) };
  });

  // "I've arrived": email (and push) everyone else, so they know without
  // checking the chat. Once per rider per ride, even if they step away and back.
  if (!everyoneHere) {
    queueNotifications(
      forMembers(memberIds, user.id, {
        type: "POOL_UPDATED",
        title: `${user.firstName} has arrived at the meeting spot`,
        body: `${user.firstName} is at ${pool.pickupSpot ?? "the meeting spot"}. Open the group chat to find each other.`,
        url: `/messages/${poolId}`,
        dedupeKey: `arrived:${poolId}:${user.id}`,
      }),
    );
  }
  // Last one there: tell everyone they're all here, so one of them can call the car.
  if (everyoneHere) {
    queueNotifications(
      forMembers(memberIds, null, {
        type: "POOL_UPDATED",
        title: "Everyone's at the meeting spot",
        body: "Everyone's here. Now one of you calls the Uber or Lyft, and you sort out paying each other.",
        url: `/pools/${poolId}`,
        dedupeKey: `everyone-here:${poolId}`,
      }),
    );
  }
  stay(poolId);
}

/** A short "how to find me" note for the pool, e.g. "red jacket, big blue suitcase". */
export async function setFindMeNote(formData: FormData) {
  const user = await requireProfile();
  const poolId = String(formData.get("poolId") ?? "");
  const note = String(formData.get("findMe") ?? "").trim().slice(0, FIND_ME_MAX);
  const member = await myMembership(user, poolId);
  if (!["OPEN", "FULL", "BOOKED"].includes(member.pool.status)) return stay(poolId); // ride is over
  await prisma.poolMember.update({ where: { id: member.id }, data: { findMeNote: note || null } });
  stay(poolId);
}
/** Safe-ride check-in: "I've been picked up" / "I arrived safely". */
export async function checkIn(formData: FormData) {
  const user = await requireProfile();
  const poolId = String(formData.get("poolId") ?? "");
  const step = formData.get("step") === "arrived" ? "arrived" : "pickedUp";
  const member = await myMembership(user, poolId);
  if (!["OPEN", "FULL", "BOOKED", "COMPLETED"].includes(member.pool.status)) return stay(poolId);

  // Check-ins only make sense on the day: from 1 hour before the window.
  if (member.pool.windowStart.getTime() - Date.now() > 3600_000) back(poolId, "#safety", "checkin_early");

  await prisma.$transaction(async (tx) => {
    if (step === "pickedUp" && !member.pickupConfirmedAt) {
      await tx.poolMember.update({ where: { id: member.id }, data: { pickupConfirmedAt: new Date() } });
      await postSystemMessage(tx, poolId, user.id, `${user.firstName} checked in: picked up`);
    }
    if (step === "arrived" && !member.arrivedAt) {
      await tx.poolMember.update({
        where: { id: member.id },
        data: { arrivedAt: new Date(), pickupConfirmedAt: member.pickupConfirmedAt ?? new Date() },
      });
      await postSystemMessage(tx, poolId, user.id, `${user.firstName} checked in: arrived safely`);
    }
  });
  stay(poolId);
}

/** Creates (or keeps) my secret share-status link for this pool. */
export async function startSharing(formData: FormData) {
  const user = await requireProfile();
  const poolId = String(formData.get("poolId") ?? "");
  const member = await myMembership(user, poolId);
  if (!member.shareToken) {
    await prisma.poolMember.update({ where: { id: member.id }, data: { shareToken: newShareToken() } });
  }
  stay(poolId);
}

/** Turns my share link off. Anyone who has it can't see anything any more. */
export async function stopSharing(formData: FormData) {
  const user = await requireProfile();
  const poolId = String(formData.get("poolId") ?? "");
  const member = await myMembership(user, poolId);
  await prisma.poolMember.update({ where: { id: member.id }, data: { shareToken: null } });
  stay(poolId);
}

/** Report that another rider never showed up (−50 reliability). Once the window has started. */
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
  if (!target) return stay(poolId);
  if (target.noShowAt || target.pickupConfirmedAt || target.atMeetingSpotAt) {
    back(poolId, "#riders", target.pickupConfirmedAt || target.atMeetingSpotAt ? "noshow_checked_in" : undefined);
  }
  // Optional: what happened. Only moderators see it.
  const note = String(formData.get("note") ?? "").trim().slice(0, 500);

  await prisma.$transaction(async (tx) => {
    await tx.poolMember.update({ where: { id: target.id }, data: { noShowAt: new Date() } });
    await recordReliability(tx, target.userId, poolId, "NO_SHOW");
    await flagIfRepeated(tx, target.userId, "NO_SHOW");
    // Also put it in the moderator queue, so a wrong report can be undone.
    await tx.report.create({
      data: { schoolId: user.schoolId, reporterId: user.id, targetUserId: target.userId, poolId, reason: "NO_SHOW", details: note || "Reported from the pool page." },
    });
    await postSystemMessage(tx, poolId, user.id, `${user.firstName} reported that ${target.user.firstName} didn't show up`);
  });
  stay(poolId);
}

/**
 * Report that another rider was late to the meeting spot (−20 reliability).
 * Counted once per rider per ride, however many people report it, and not on
 * top of a no-show. Moderators see it and can undo it.
 */
export async function reportLate(formData: FormData) {
  const user = await requireProfile();
  const poolId = String(formData.get("poolId") ?? "");
  const targetId = String(formData.get("memberId") ?? "");
  const me = await myMembership(user, poolId);
  if (me.pool.windowStart > new Date()) back(poolId, "#rate");

  const target = await prisma.poolMember.findFirst({
    where: { id: targetId, poolId, status: "APPROVED", userId: { not: user.id } },
  });
  if (!target || target.noShowAt) return stay(poolId);
  const already = await prisma.reliabilityEvent.count({ where: { userId: target.userId, poolId, type: "LATE_ARRIVAL" } });
  if (already > 0) return stay(poolId);

  await prisma.$transaction(async (tx) => {
    await recordReliability(tx, target.userId, poolId, "LATE_ARRIVAL");
    await tx.report.create({
      data: { schoolId: user.schoolId, reporterId: user.id, targetUserId: target.userId, poolId, reason: "OTHER", details: "Late to the meeting spot (reported after the ride)." },
    });
  });
  stay(poolId);
}


/**
 * After the ride: "they didn't pay their share". OffCampus doesn't handle
 * money (riders pay each other back with Venmo, Zelle, Cash App or Uber Split
 * Fare), so any rider in the ride can say so. It counts once per rider per
 * ride (-100 reliability) and our team sees it in admin reports.
 */
export async function reportUnpaid(formData: FormData) {
  const user = await requireProfile();
  const poolId = String(formData.get("poolId") ?? "");
  const targetId = String(formData.get("memberId") ?? "");
  const me = await myMembership(user, poolId);
  if (me.pool.windowStart > new Date()) back(poolId, "#rate");

  const target = await prisma.poolMember.findFirst({
    where: { id: targetId, poolId, status: "APPROVED", userId: { not: user.id } },
  });
  if (!target || target.noShowAt) return stay(poolId);
  const already = await prisma.reliabilityEvent.count({ where: { userId: target.userId, poolId, type: "UNPAID_SHARE" } });
  if (already > 0) return stay(poolId);

  await prisma.$transaction(async (tx) => {
    await recordReliability(tx, target.userId, poolId, "UNPAID_SHARE");
    await tx.report.create({
      data: { schoolId: user.schoolId, reporterId: user.id, targetUserId: target.userId, poolId, reason: "OTHER", details: "Didn't pay their share (reported after the ride)." },
    });
  });
  stay(poolId);
}
