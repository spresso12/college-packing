"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { redirect } from "next/navigation";
import { runScheduledJobs } from "@/lib/jobs";

/** Turns break/finals-week mode on or off for the admin's school. */
export async function setBreakMode(formData: FormData) {
  const admin = await requireAdmin();
  const on = formData.get("on") === "true";
  await prisma.school.update({ where: { id: admin.schoolId }, data: { breakModeOn: on } });
  revalidatePath("/", "layout");
}

/** Runs the scheduled jobs right now (reminders, closing finished rides...). */
export async function runJobsNow() {
  await requireAdmin();
  const s = await runScheduledJobs();
  redirect(`/admin?jobs=${s.notificationsSent}-${s.tripsExpired}-${s.alertsExpired}`);
}
