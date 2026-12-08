"use server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { newInviteCode } from "@/lib/invites";

/** A labeled invite link for a dorm, club or event, so we can see which ones work. */
export async function createInvite(formData: FormData) {
  const admin = await requireAdmin();
  const label = String(formData.get("label") ?? "").trim().slice(0, 60);
  if (!label) return;
  await prisma.invite.create({ data: { code: newInviteCode(), schoolId: admin.schoolId, createdById: admin.id, label } });
  revalidatePath("/admin/invites");
}

export async function setInviteActive(formData: FormData) {
  const admin = await requireAdmin();
  await prisma.invite.updateMany({
    where: { id: String(formData.get("inviteId") ?? ""), schoolId: admin.schoolId },
    data: { isActive: formData.get("active") === "true" },
  });
  revalidatePath("/admin/invites");
}
