import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireProfile } from "@/lib/session";
import { departureOf } from "@/lib/reliability";
import { RATING_DAYS, reportWindowOpen } from "@/lib/rides";
import { formatDayLabel, formatTime } from "@/lib/time";
import { ReportForm } from "./ReportForm";
import { REPORT_CHOICES, reportModeFor } from "@/lib/report-rules";

export const metadata = { title: "Report · OffCampus" };

// /report?user=<id>&pool=<id>: report someone you were in a ride with
// (didn't show up, was late, didn't pay their share), or rate someone who
// left it (left at the last minute). Choices: lib/report-rules.ts.
export default async function ReportPage({ searchParams }: { searchParams: Promise<{ user?: string; pool?: string }> }) {
  const me = await requireProfile();
  const { user: userId, pool: poolId } = await searchParams;
  if (!userId || !poolId || userId === me.id) notFound();

  // Only riders in the same ride (or someone who left it: see lib/report-rules.ts).
  const pool = await prisma.pool.findFirst({
    where: { id: poolId, schoolId: me.schoolId },
    select: {
      id: true,
      pickupTime: true,
      windowStart: true,
      completedAt: true,
      members: {
        where: { userId: { in: [me.id, userId] }, status: { in: ["APPROVED", "LEFT"] } },
        select: { userId: true, status: true, leftAt: true, leaveReason: true, user: { select: { id: true, firstName: true } } },
      },
    },
  });
  const mine = pool?.members.find((m) => m.userId === me.id);
  const theirs = pool?.members.find((m) => m.userId === userId);
  const mode = reportModeFor(mine, theirs);
  if (!pool || !theirs || !mode) notFound();
  const target = theirs.user;

  const leaves = departureOf(pool);
  // Someone who left can be rated right away; riding together, after the leave time.
  const closed = !reportWindowOpen(mode === "left" ? theirs.leftAt : pool.completedAt);
  const tz = me.school.timezone;

  return (
    <div className="space-y-4 pt-4">
      <div>
        <Link href={`/pools/${pool.id}`} className="text-sm text-brand-600">← Back to the ride</Link>
        <h1 className="mt-1 text-2xl font-bold">
          {mode === "left" ? `Rate ${target.firstName}'s reliability` : `Report ${target.firstName}`}
        </h1>
        <p className="text-sm text-stone-600">
          {mode === "left" ? `${target.firstName} left this ride. ` : ""}
          {target.firstName} won&apos;t be told who {mode === "left" ? "rated" : "reported"} them.
        </p>
      </div>

      <div className="card">
        {closed ? (
          <p className="text-sm text-stone-700">Reports close {RATING_DAYS} days after the ride, so this one can&apos;t be reported anymore.</p>
        ) : mode === "rode" && leaves > new Date() ? (
          <p className="text-sm text-stone-700">
            You can report {target.firstName} once the ride&apos;s leave time has passed ({formatDayLabel(leaves, tz)},{" "}
            {formatTime(leaves, tz)}).
          </p>
        ) : (
          <ReportForm userId={target.id} poolId={pool.id} choices={REPORT_CHOICES[mode]} />
        )}
      </div>
    </div>
  );
}
