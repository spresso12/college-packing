// GET /api/tick runs the scheduled jobs (ride reminders, closing finished rides).
//
// GitHub Actions calls it every 5 minutes (see .github/workflows/tick.yml at
// the top of the repo), so "your ride leaves in 30 minutes" goes out on time.
//
// It needs no password: the jobs are safe to repeat (reminders are never sent
// twice), and they run at most once every 3 minutes however often this is
// called. It's the same thing that already happens when someone opens a page.
import { NextResponse } from "next/server";
import { runScheduledJobs } from "@/lib/jobs";
import { MINUTE, isRateLimited } from "@/lib/rate-limit";

export const dynamic = "force-dynamic"; // never cache this route

export async function GET() {
  if (await isRateLimited("scheduled-jobs-tick", 1, 3 * MINUTE)) {
    return NextResponse.json({ ok: true, skipped: "ran less than 3 minutes ago" });
  }
  const summary = await runScheduledJobs();
  return NextResponse.json({ ok: true, ...summary });
}
