import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireProfile } from "@/lib/session";
import { departureOf } from "@/lib/reliability";
import { RATING_DAYS, reportWindowOpen } from "@/lib/rides";
import { formatDayLabel, formatTime } from "@/lib/time";
import { ReportForm } from "./ReportForm";

export const metadata = { title: "Report · OffCampus" };

// /report?user=<id>&pool=<id>: report someone you were in a ride with
// (didn't show up, was late, didn't pay their share).
export default async function ReportPage({ searchParams }: { searchParams: Promise<{ user?: string; pool?: string }> }) {
  const me = await requireProfile();
  const { user: userId, pool: poolId } = await searchParams;
  if (!userId || !poolId || userId === me.id) notFound();

  // Only riders in the same ride.
  const pool = await prisma.pool.findFirst({
    where: { id: poolId, schoolId: me.schoolId, members: { some: { userId: me.id, status: "APPROVED" } } },
    select: { id: true, pickupTime: true, windowStart: true, completedAt: true, members: { where: { userId, status: "APPROVED" }, select: { user: { select: { id: true, firstName: true } } } } },
  });
  const target = pool?.members[0]?.user;
  if (!pool || !target) notFound();

  const leaves = departureOf(pool);
  const tz = me.school.timezone;

  return (
    <div className="space-y-4 pt-4">
      <div>
        <Link href={`/pools/${pool.id}`} className="text-sm text-brand-600">← Back to the ride</Link>
        <h1 className="mt-1 text-2xl font-bold">Report {target.firstName}</h1>
        <p className="text-sm text-stone-600">{target.firstName} won&apos;t be told who reported them.</p>
      </div>

      <div className="card">
        {!reportWindowOpen(pool.completedAt) ? (
          <p className="text-sm text-stone-700">Reports close {RATING_DAYS} days after the ride, so this one can&apos;t be reported anymore.</p>
        ) : leaves > new Date() ? (
          <p className="text-sm text-stone-700">
            You can report {target.firstName} once the ride&apos;s leave time has passed ({formatDayLabel(leaves, tz)},{" "}
            {formatTime(leaves, tz)}).
          </p>
        ) : (
          <ReportForm userId={target.id} poolId={pool.id} />
        )}
      </div>
    </div>
  );
}
