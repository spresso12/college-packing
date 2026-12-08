// GET /api/cron runs the scheduled jobs (reminders, check-in nudges, closing
// finished rides). A scheduler calls it every 10–15 minutes.
//
// It's protected by CRON_SECRET: the caller must send the header
//   Authorization: Bearer <CRON_SECRET>
// Vercel Cron sends this automatically when CRON_SECRET is set in the project.
import { NextResponse } from "next/server";
import { runScheduledJobs } from "@/lib/jobs";

export const dynamic = "force-dynamic"; // never cache this route

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "CRON_SECRET is not set" }, { status: 500 });
  }
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const summary = await runScheduledJobs();
  return NextResponse.json({ ok: true, ...summary });
}
