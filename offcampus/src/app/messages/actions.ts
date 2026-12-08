"use server";
// Messages tab actions.
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireProfile } from "@/lib/session";

/**
 * Swipe left, then "Delete": removes a group chat from MY Messages list.
 * The others still have it, I'm still in the ride, and nothing is erased.
 * If someone sends a new message, the chat shows up again (see inboxFor).
 */
export async function hideChat(formData: FormData) {
  const user = await requireProfile();
  const poolId = String(formData.get("poolId") ?? "");
  const now = new Date();
  // Also mark it read, so it doesn't count toward the red number on the tab.
  await prisma.poolMember.updateMany({ where: { poolId, userId: user.id }, data: { chatHiddenAt: now, chatReadAt: now } });
  revalidatePath("/messages");
}
