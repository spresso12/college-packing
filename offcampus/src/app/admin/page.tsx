import Link from "next/link";
import { requireAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import { runJobsNow, setBreakMode } from "./actions";
import { ChartColumn, Check } from "lucide-react";
import { Ico } from "@/components/icons";

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ jobs?: string }> }) {
  const { jobs } = await searchParams;
  const [sent, expired, alerts] = (jobs ?? "").split("-").map(Number);
  const admin = await requireAdmin();
  const school = admin.school;
  const openReports = await prisma.report.count({ where: { schoolId: school.id, status: { in: ["OPEN", "REVIEWING"] } } });

  return (
    <div className="space-y-4 pt-4">
      <h1 className="text-2xl font-bold">Admin · {school.shortName}</h1>

      <section className="card space-y-3">
        <div>
          <h2 className="font-semibold">Break / finals-week mode</h2>
          <p className="text-sm text-stone-600">
            Puts airport trips first in Rides and shows a banner.
          </p>
        </div>
        <form action={setBreakMode} className="flex items-center justify-between">
          <span className={`text-sm font-semibold ${school.breakModeOn ? "text-emerald-700" : "text-stone-500"}`}>
            {school.breakModeOn ? "● On" : "○ Off"}
          </span>
          <input type="hidden" name="on" value={school.breakModeOn ? "false" : "true"} />
          <button type="submit" className={school.breakModeOn ? "btn-secondary py-2" : "btn-primary py-2"}>
            Turn {school.breakModeOn ? "off" : "on"}
          </button>
        </form>
      </section>

      <Link href="/admin/analytics" className="card flex items-center justify-between">
        <div>
          <h2 className="font-semibold"><Ico as={ChartColumn} className="mr-1" />Analytics</h2>
        </div>
        <span aria-hidden>→</span>
      </Link>

      <Link href="/admin/reports" className={`card flex items-center justify-between ${openReports > 0 ? "border-red-300" : ""}`}>
        <div>
          <h2 className="font-semibold">Reports {openReports > 0 && <span className="ml-1 rounded-full bg-red-600 px-2 py-0.5 text-xs text-white">{openReports}</span>}</h2>
          <p className="text-sm text-stone-600">Moderation queue and flagged accounts</p>
        </div>
        <span aria-hidden>→</span>
      </Link>

      <Link href="/admin/hotspots" className="card flex items-center justify-between">
        <div>
          <h2 className="font-semibold">Hotspots</h2>
          <p className="text-sm text-stone-600">Destination shortcuts</p>
        </div>
        <span aria-hidden>→</span>
      </Link>

      <Link href="/admin/spots" className="card flex items-center justify-between">
        <div>
          <h2 className="font-semibold">Meeting spots</h2>
          <p className="text-sm text-stone-600">Where riders meet, and pickup checks</p>
        </div>
        <span aria-hidden>→</span>
      </Link>

      <Link href="/admin/invites" className="card flex items-center justify-between">
        <div>
          <h2 className="font-semibold">Invite links</h2>
          <p className="text-sm text-stone-600">For dorms, clubs and events</p>
        </div>
        <span aria-hidden>→</span>
      </Link>

      <section className="card space-y-2 text-sm">
        <h2 className="font-semibold">Scheduled jobs</h2>
        <p className="text-stone-600">
          Reminders, check-in nudges, rating prompts and closing finished rides. They run automatically; this runs them
          now.
        </p>
        {jobs && (
          <p className="text-emerald-700">
            <Ico as={Check} className="mr-1" />Done: {sent} notification{sent === 1 ? "" : "s"} sent, {expired} trip{expired === 1 ? "" : "s"} expired, {alerts} old
            alert{alerts === 1 ? "" : "s"} closed.
          </p>
        )}
        <form action={runJobsNow}>
          <button type="submit" className="btn-secondary w-full py-2">Run now</button>
        </form>
      </section>
    </div>
  );
}
