// Logs a product event for the admin dashboard, for things we can't count
// from other tables (e.g. "someone opened an invite link"). Never throws.
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

export async function track(schoolId: string, name: string, props?: Prisma.InputJsonObject, userId?: string) {
  try {
    await prisma.analyticsEvent.create({ data: { schoolId, name, props, userId } });
  } catch {
    // Analytics must never break the page.
  }
}
