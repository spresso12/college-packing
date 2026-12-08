"use server";

import { requireAdmin } from "@/lib/session";
import { redirect } from "next/navigation";
import { runScheduledJobs } from "@/lib/jobs";

/** Runs the scheduled jobs right now (reminders, closing finished rides...). */
export async function runJobsNow() {
  await requireAdmin();
  const s = await runScheduledJobs();
  redirect(`/admin?jobs=${s.notificationsSent}-${s.tripsExpired}-${s.alertsExpired}`);
}
