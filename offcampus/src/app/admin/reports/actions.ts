"use server";
// Moderator actions for /admin/reports.
import { revalidatePath } from "next/cache";
import type { UserStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { undoReliability } from "@/lib/reliability";

/** Close a report: RESOLVED (acted on) or DISMISSED (nothing wrong). */
export async function closeReport(formData: FormData) {
  const admin = await requireAdmin();
  const id = String(formData.get("reportId") ?? "");
  const outcome = formData.get("outcome") === "dismiss" ? "DISMISSED" : "RESOLVED";
  const note = String(formData.get("note") ?? "").trim().slice(0, 500) || null;
  await prisma.report.updateMany({
    where: { id, schoolId: admin.schoolId },
    data: { status: outcome, resolvedById: admin.id, resolutionNote: note },
  });
  revalidatePath("/admin/reports");
}

/**
 * Change an account's status. Suspending or banning also signs them out
 * everywhere (their sessions are deleted), and they can't sign back in.
 */
export async function setUserStatus(formData: FormData) {
  const admin = await requireAdmin();
  const userId = String(formData.get("userId") ?? "");
  const status = String(formData.get("status") ?? "") as UserStatus;
  if (!["ACTIVE", "FLAGGED", "SUSPENDED", "BANNED"].includes(status) || userId === admin.id) return;

  const user = await prisma.user.findFirst({ where: { id: userId, schoolId: admin.schoolId } });
  if (!user) return;
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: { status, flagReason: status === "ACTIVE" ? null : user.flagReason },
    });
    if (status === "SUSPENDED" || status === "BANNED") {
      await tx.session.deleteMany({ where: { userId: user.id } });
    }
  });
  revalidatePath("/admin/reports");
}

/** Undo a no-show or unpaid flag that turned out to be wrong (gives the points back). */
export async function undoFlag(formData: FormData) {
  const admin = await requireAdmin();
  const eventId = String(formData.get("eventId") ?? "");
  const event = await prisma.reliabilityEvent.findFirst({
    where: { id: eventId, user: { schoolId: admin.schoolId }, type: { in: ["NO_SHOW", "UNPAID_SHARE", "LATE_CANCEL", "LATE_ARRIVAL"] } },
  });
  if (!event) return;
  await prisma.$transaction(async (tx) => {
    await undoReliability(tx, [event.id]);
    if (event.poolId && event.type === "NO_SHOW") {
      await tx.poolMember.updateMany({ where: { poolId: event.poolId, userId: event.userId }, data: { noShowAt: null } });
    }
    if (event.poolId && event.type === "UNPAID_SHARE") {
      await tx.poolMember.updateMany({ where: { poolId: event.poolId, userId: event.userId }, data: { paymentFlaggedAt: null } });
    }
  });
  revalidatePath("/admin/reports");
}
