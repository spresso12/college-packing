import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { formatDayLabel, formatTime } from "@/lib/time";
import { closeReport, setUserStatus, undoFlag } from "./actions";

const REASON_LABELS: Record<string, string> = {
  SAFETY: "🚨 Safety",
  HARASSMENT: "⚠️ Harassment",
  NO_SHOW: "👻 No-show",
  FAKE_ACCOUNT: "🎭 Fake account",
  PAYMENT: "💸 Payment",
  SPAM: "📢 Spam",
  OTHER: "Other",
};

// The moderator queue: open reports (safety first), flagged accounts, and
// recent no-show / unpaid flags that a moderator may need to undo.
export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const admin = await requireAdmin();
  const { show } = await searchParams;
  const tz = admin.school.timezone;
  const showClosed = show === "closed";

  const userFields = { select: { id: true, firstName: true, email: true, status: true, reliabilityScore: true, flagReason: true } };
  const [reports, flaggedUsers, flags] = await Promise.all([
    prisma.report.findMany({
      where: { schoolId: admin.schoolId, status: showClosed ? { in: ["RESOLVED", "DISMISSED"] } : { in: ["OPEN", "REVIEWING"] } },
      include: { reporter: userFields, targetUser: userFields, message: { select: { body: true } }, pool: { select: { id: true, placeName: true } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.user.findMany({
      where: { schoolId: admin.schoolId, status: { in: ["FLAGGED", "SUSPENDED", "BANNED"] } },
      select: userFields.select,
      orderBy: { updatedAt: "desc" },
      take: 50,
    }),
    prisma.reliabilityEvent.findMany({
      where: { user: { schoolId: admin.schoolId }, type: { in: ["NO_SHOW", "UNPAID_SHARE", "LATE_CANCEL"] } },
      include: { user: { select: { firstName: true, email: true } }, pool: { select: { id: true, placeName: true } } },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
  ]);

  // Safety and harassment first.
  const urgent = (r: (typeof reports)[number]) => (r.reason === "SAFETY" || r.reason === "HARASSMENT" ? 0 : 1);
  reports.sort((a, b) => urgent(a) - urgent(b));

  return (
    <div className="space-y-5 pt-4">
      <div>
        <Link href="/admin" className="text-sm text-indigo-600">← Admin</Link>
        <h1 className="mt-1 text-2xl font-bold">Reports</h1>
        <p className="text-sm text-slate-600">
          {showClosed ? "Closed reports" : "Open reports, safety first."}{" "}
          <Link href={showClosed ? "/admin/reports" : "/admin/reports?show=closed"} className="text-indigo-600 underline">
            {showClosed ? "Show open" : "Show closed"}
          </Link>
        </p>
      </div>

      {reports.length === 0 && <div className="card text-sm text-slate-600">Nothing here. 🎉</div>}
      {reports.map((r) => (
        <section key={r.id} className={`card space-y-2 text-sm ${urgent(r) === 0 ? "border-red-300" : ""}`}>
          <div className="flex items-center justify-between">
            <span className="font-semibold">{REASON_LABELS[r.reason]}</span>
            <span className="text-xs text-slate-500">{formatDayLabel(r.createdAt, tz)} {formatTime(r.createdAt, tz)}</span>
          </div>
          <p>
            <strong>{r.reporter.firstName}</strong> <span className="text-slate-500">({r.reporter.email})</span> reported{" "}
            <strong>{r.targetUser?.firstName ?? "a message"}</strong>
            {r.targetUser && <span className="text-slate-500"> ({r.targetUser.email}, reliability {r.targetUser.reliabilityScore}, {r.targetUser.status.toLowerCase()})</span>}
          </p>
          {r.pool && <p className="text-xs text-slate-500">Pool: {r.pool.placeName}</p>}
          {r.message && <blockquote className="rounded-xl bg-slate-50 p-2 text-slate-700">&ldquo;{r.message.body}&rdquo;</blockquote>}
          {r.details && <p className="whitespace-pre-wrap text-slate-700">{r.details}</p>}
          {r.resolutionNote && <p className="text-xs text-slate-500">Note: {r.resolutionNote}</p>}

          {!showClosed && (
            <div className="space-y-2 border-t border-slate-100 pt-2">
              <form action={closeReport} className="flex gap-2">
                <input type="hidden" name="reportId" value={r.id} />
                <input name="note" placeholder="Note (optional)" className="input flex-1 py-1.5 text-xs" aria-label="Note" />
                <button name="outcome" value="resolve" className="btn-secondary px-2 py-1 text-xs">Resolved</button>
                <button name="outcome" value="dismiss" className="btn-secondary px-2 py-1 text-xs">Dismiss</button>
              </form>
              {r.targetUser && <StatusButtons userId={r.targetUser.id} current={r.targetUser.status} />}
            </div>
          )}
        </section>
      ))}

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-slate-500">Flagged, suspended and banned accounts</h2>
        {flaggedUsers.length === 0 && <p className="text-sm text-slate-500">None.</p>}
        {flaggedUsers.map((u) => (
          <div key={u.id} className="card space-y-2 text-sm">
            <p>
              <strong>{u.firstName}</strong> <span className="text-slate-500">({u.email})</span> · {u.status.toLowerCase()} · reliability {u.reliabilityScore}
            </p>
            {u.flagReason && <p className="text-xs text-slate-500">{u.flagReason}</p>}
            <StatusButtons userId={u.id} current={u.status} />
          </div>
        ))}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-slate-500">Recent reliability penalties</h2>
        <p className="text-xs text-slate-500">If one was a mistake (e.g. a false no-show report), undo it to give the points back.</p>
        {flags.length === 0 && <p className="text-sm text-slate-500">None.</p>}
        {flags.map((e) => (
          <div key={e.id} className="card flex items-center justify-between gap-2 text-sm">
            <span>
              <strong>{e.user.firstName}</strong> · {e.type.replace("_", " ").toLowerCase()} ({e.delta}) · {e.pool?.placeName ?? "—"} ·{" "}
              <span className="text-slate-500">{formatDayLabel(e.createdAt, tz)}</span>
            </span>
            <form action={undoFlag}>
              <input type="hidden" name="eventId" value={e.id} />
              <button className="btn-secondary px-2 py-1 text-xs">Undo</button>
            </form>
          </div>
        ))}
      </section>
    </div>
  );
}

function StatusButtons({ userId, current }: { userId: string; current: string }) {
  const options = [
    ["ACTIVE", "Mark OK"],
    ["SUSPENDED", "Suspend"],
    ["BANNED", "Ban"],
  ].filter(([s]) => s !== current);
  return (
    <form action={setUserStatus} className="flex flex-wrap gap-2">
      <input type="hidden" name="userId" value={userId} />
      {options.map(([status, label]) => (
        <button
          key={status}
          name="status"
          value={status}
          className={`btn-secondary px-2 py-1 text-xs ${status === "BANNED" ? "border-red-300 text-red-700" : ""}`}
        >
          {label}
        </button>
      ))}
    </form>
  );
}
