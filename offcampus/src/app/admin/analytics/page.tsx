import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { formatDollars } from "@/lib/trips";
import { PROMOTE_MIN_STUDENTS } from "@/lib/clustering";
import {
  averageSavings,
  hourHistogram,
  matchRate,
  poolFareCents,
  recentWeeks,
  topDestinationsByWeek,
} from "@/lib/analytics";
import { MapPin, Sparkles } from "lucide-react";
import { Ico } from "@/components/icons";

export const metadata = { title: "Analytics · OffCampus" };

const PERIODS = [7, 30, 90] as const;
const WEEKS_SHOWN = 6;
const DAY = 86_400_000;

// The admin dashboard: is OffCampus working? (/admin/analytics?days=30)
export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const admin = await requireAdmin();
  const schoolId = admin.schoolId;
  const tz = admin.school.timezone;
  const { days: daysParam } = await searchParams;
  const days = PERIODS.find((p) => String(p) === daysParam) ?? 30;
  const now = new Date();
  const since = new Date(now.getTime() - days * DAY);
  const weeks = recentWeeks(now, tz, WEEKS_SHOWN);
  const weeksSince = new Date(now.getTime() - (WEEKS_SHOWN * 7 + 1) * DAY);

  const [
    tripsPosted,
    departed,
    matched,
    completedPools,
    noShows,
    lateCancels,
    alertsMade,
    alertsAnswered,
    newStudents,
    invitedStudents,
    notificationsSent,
    postedTrips,
    weekTrips,
    suggested,
    clusters,
  ] = await Promise.all([
    prisma.trip.count({ where: { schoolId, createdAt: { gte: since } } }),
    // Trips whose departure window ended in the period (cancelled ones don't count).
    prisma.trip.count({ where: { schoolId, latestDeparture: { gte: since, lt: now }, status: { not: "CANCELLED" } } }),
    prisma.trip.count({ where: { schoolId, latestDeparture: { gte: since, lt: now }, status: { in: ["POOLED", "COMPLETED"] } } }),
    prisma.pool.findMany({
      where: { schoolId, status: "COMPLETED", completedAt: { gte: since } },
      select: {
        actualFareCents: true,
        estFareLowCents: true,
        estFareHighCents: true,
        members: { where: { status: "APPROVED" }, select: { trip: { select: { partySize: true } } } },
      },
    }),
    prisma.reliabilityEvent.count({ where: { type: "NO_SHOW", createdAt: { gte: since }, user: { schoolId } } }),
    prisma.reliabilityEvent.count({ where: { type: "LATE_CANCEL", createdAt: { gte: since }, user: { schoolId } } }),
    prisma.waitlistRequest.count({ where: { schoolId, createdAt: { gte: since } } }),
    prisma.waitlistRequest.count({ where: { schoolId, createdAt: { gte: since }, notifiedAt: { not: null } } }),
    prisma.user.count({ where: { schoolId, createdAt: { gte: since } } }),
    prisma.user.count({ where: { schoolId, createdAt: { gte: since }, invitedById: { not: null } } }),
    prisma.notification.count({ where: { createdAt: { gte: since }, user: { schoolId } } }),
    // For "demand by time of day".
    prisma.trip.findMany({ where: { schoolId, createdAt: { gte: since } }, select: { earliestDeparture: true }, take: 20_000 }),
    // For "top destinations by week".
    prisma.trip.findMany({
      where: { schoolId, createdAt: { gte: weeksSince } },
      select: { createdAt: true, placeName: true, hotspot: { select: { name: true } }, cluster: { select: { label: true } } },
      take: 20_000,
    }),
    prisma.hotspot.findMany({ where: { schoolId, source: "SUGGESTED" }, orderBy: { createdAt: "desc" } }),
    prisma.destinationCluster.findMany({
      where: { schoolId, promotedHotspotId: null },
      orderBy: { requestCount: "desc" },
      take: 8,
      select: { id: true, label: true, requestCount: true, trips: { select: { userId: true }, distinct: ["userId"] } },
    }),
  ]);

  const rate = matchRate(matched, departed);
  const savings = averageSavings(
    completedPools.map((p) => ({ fareCents: poolFareCents(p), seats: p.members.reduce((n, m) => n + (m.trip?.partySize ?? 1), 0) })),
  );
  const riders = completedPools.reduce((n, p) => n + p.members.length, 0);
  const hours = hourHistogram(postedTrips.map((t) => t.earliestDeparture), tz);
  const destinations = topDestinationsByWeek(
    weekTrips.map((t) => ({ destination: t.hotspot?.name ?? t.cluster?.label ?? t.placeName, createdAt: t.createdAt })),
    weeks,
    tz,
  );

  const tiles: { label: string; value: string; detail: string }[] = [
    { label: "Trips posted", value: String(tripsPosted), detail: `last ${days} days` },
    { label: "Match rate", value: rate === null ? "—" : `${rate}%`, detail: `${matched} of ${departed} trips that left found a pool` },
    { label: "Completed rides", value: String(completedPools.length), detail: `${riders} riders` },
    {
      label: "Avg. saved per rider",
      value: savings.perRiderCents === null ? "—" : formatDollars(savings.perRiderCents),
      detail: savings.riders ? `vs. riding alone · ${formatDollars(savings.totalCents)} total` : "no fares yet",
    },
    { label: "No-shows", value: String(noShows), detail: `${lateCancels} late cancel${lateCancels === 1 ? "" : "s"}` },
    { label: "Ride alerts", value: String(alertsMade), detail: `${alertsAnswered} got a matching trip` },
    { label: "New students", value: String(newStudents), detail: `${invitedStudents} from invite links` },
    { label: "Notifications", value: String(notificationsSent), detail: "in-app, email and push" },
  ];

  return (
    <div className="space-y-5 pt-4">
      <div>
        <Link href="/admin" className="text-sm text-brand-600">← Admin</Link>
        <h1 className="mt-1 text-2xl font-bold">Analytics · {admin.school.shortName}</h1>
      </div>

      {/* Period picker: plain links, so the choice lives in the URL. */}
      <nav className="flex gap-2 text-sm" aria-label="Time period">
        {PERIODS.map((p) => (
          <Link
            key={p}
            href={`/admin/analytics?days=${p}`}
            aria-current={p === days ? "page" : undefined}
            className={`rounded-full border px-3 py-1 ${p === days ? "border-brand-600 bg-brand-50 font-semibold text-brand-700" : "border-stone-300 text-stone-600"}`}
          >
            {p} days
          </Link>
        ))}
      </nav>

      <section className="grid grid-cols-2 gap-2">
        {tiles.map((t) => (
          <div key={t.label} className="card p-3">
            <p className="text-sm font-medium text-stone-600">{t.label}</p>
            <p className="text-2xl font-bold tabular-nums text-stone-900">{t.value}</p>
            <p className="text-sm text-stone-600">{t.detail}</p>
          </div>
        ))}
      </section>

      <HourChart hours={hours} />

      <section className="card space-y-2 text-sm">
        <div>
          <h2 className="font-semibold">Top destinations by week</h2>
          <p className="text-sm text-stone-600">
            Trips posted per week (weeks start Monday). Typed-in places within 500 m are grouped together.
          </p>
        </div>
        {destinations.length === 0 ? (
          <p className="text-stone-600">No trips in the last {WEEKS_SHOWN} weeks.</p>
        ) : (
          <div className="-mx-1 overflow-x-auto">
            <table className="w-full text-sm tabular-nums">
              <thead>
                <tr className="text-stone-600">
                  <th className="px-1 py-1 text-left font-medium">Destination</th>
                  {weeks.map((w) => (
                    <th key={w} className="px-1 py-1 text-right font-medium">{shortDate(w)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {destinations.map((row) => (
                  <tr key={row.destination} className="border-t border-stone-100">
                    <td className="max-w-32 truncate px-1 py-1.5 text-stone-800" title={row.destination}>{row.destination}</td>
                    {row.counts.map((n, i) => (
                      <td key={weeks[i]} className={`px-1 py-1.5 text-right ${n === 0 ? "text-stone-300" : "font-semibold text-stone-900"}`}>{n}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card space-y-2 text-sm">
        <div>
          <h2 className="font-semibold">Suggested hotspots</h2>
          <p className="text-sm text-stone-600">
            When {PROMOTE_MIN_STUDENTS} different students type in the same place, it becomes a shortcut for everyone. Hide or
            rename them on the <Link href="/admin/hotspots" className="text-brand-600 underline">Hotspots</Link> page.
          </p>
        </div>
        {suggested.length === 0 ? (
          <p className="text-stone-600">None yet.</p>
        ) : (
          <ul className="space-y-0.5">
            {suggested.map((h) => (
              <li key={h.id}><Ico as={Sparkles} className="mr-1" />{h.name}{!h.isActive && <span className="text-stone-600"> (hidden)</span>}</li>
            ))}
          </ul>
        )}
        {clusters.length > 0 && (
          <>
            <p className="pt-1 text-sm font-medium text-stone-600">Getting close</p>
            <ul className="space-y-0.5 text-sm">
              {clusters.map((c) => (
                <li key={c.id} className="flex justify-between">
                  <span className="truncate"><Ico as={MapPin} className="mr-1" />{c.label}</span>
                  <span className="shrink-0 tabular-nums text-stone-600">
                    {c.trips.length} of {PROMOTE_MIN_STUDENTS} students · {c.requestCount} trip{c.requestCount === 1 ? "" : "s"}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <p className="text-center text-sm text-stone-600">
        Match rate counts trips whose departure window ended in the period, not counting cancelled ones. Savings compare each
        rider&apos;s share with paying the whole fare alone, using the booked fare (or the middle of the estimate).
      </p>
    </div>
  );
}

/** "2026-12-07" -> "12/7" */
function shortDate(day: string): string {
  const [, m, d] = day.split("-");
  return `${Number(m)}/${Number(d)}`;
}

function hourLabel(h: number): string {
  if (h === 0) return "12am";
  if (h === 12) return "12pm";
  return h < 12 ? `${h}am` : `${h - 12}pm`;
}

/**
 * "When do students want to leave?": trips by departure hour.
 * One series, so one color (no legend; the title names it). Hovering or
 * tapping a bar shows its exact count; the table below has every number.
 */
function HourChart({ hours }: { hours: number[] }) {
  const max = Math.max(1, ...hours);
  const total = hours.reduce((a, b) => a + b, 0);
  const peak = hours.indexOf(Math.max(...hours));

  return (
    <section className="card space-y-3 text-sm">
      <div>
        <h2 className="font-semibold">When students want to leave</h2>
        <p className="text-sm text-stone-600">
          {total === 0 ? "No trips in this period." : `Trips by earliest departure time. Busiest: ${hourLabel(peak)}–${hourLabel((peak + 1) % 24)}.`}
        </p>
      </div>
      {total > 0 && (
        <>
          <div className="relative h-32 border-b border-stone-300" role="img" aria-label={`Bar chart of trips by hour. Busiest hour ${hourLabel(peak)}.`}>
            {/* Recessive gridline at the top value */}
            <div className="absolute inset-x-0 top-0 border-t border-dashed border-stone-200" />
            <span className="absolute -top-2 right-0 bg-white pl-1 text-[10px] tabular-nums text-stone-600">{max}</span>
            <div className="absolute inset-0 flex items-end gap-[2px]">
              {hours.map((n, h) => (
                <div key={h} className="group relative flex h-full flex-1 items-end" tabIndex={0} aria-label={`${hourLabel(h)}: ${n} trips`}>
                  {/* The hit target is the whole column, bigger than the bar itself. */}
                  <div
                    className={`w-full rounded-t-[4px] ${h === peak ? "bg-brand-600" : "bg-brand-400"} group-hover:bg-brand-700 group-focus:bg-brand-700`}
                    style={{ height: n === 0 ? 0 : `${Math.max(4, (n / max) * 100)}%` }}
                  />
                  <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-stone-900 px-2 py-1 text-[11px] text-white group-hover:block group-focus:block">
                    {hourLabel(h)} · {n} trip{n === 1 ? "" : "s"}
                  </span>
                </div>
              ))}
            </div>
          </div>
          {/* Axis labels sit under the middle of their bar. */}
          <div className="relative h-3 text-[10px] text-stone-600">
            {[0, 6, 12, 18].map((h) => (
              <span key={h} className="absolute -translate-x-1/2" style={{ left: `${((h + 0.5) / 24) * 100}%` }}>{hourLabel(h)}</span>
            ))}
          </div>
          <details className="text-sm">
            <summary className="cursor-pointer text-stone-600">Show as a table</summary>
            <table className="mt-2 w-full tabular-nums">
              <tbody>
                {hours.map((n, h) => (
                  <tr key={h} className="border-t border-stone-100">
                    <td className="py-0.5">{hourLabel(h)}–{hourLabel((h + 1) % 24)}</td>
                    <td className="py-0.5 text-right">{n}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </section>
  );
}
