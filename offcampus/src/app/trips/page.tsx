import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireProfile } from "@/lib/session";
import { routeLabel, tripCardInclude } from "@/lib/trips";
import { TripCard } from "@/components/TripCard";
import { PoolCard } from "@/components/PoolCard";
import { ACTIVE_POOL_STATUSES, approvedMembers, poolInclude } from "@/lib/pools";
import { formatDayLabel, formatTime } from "@/lib/time";
import { completeFinishedPools, RATING_DAYS } from "@/lib/rides";
import { Bell, Car, ChevronRight, Star, UserPlus } from "lucide-react";
import { CategoryIcon, HeroIcon, Ico } from "@/components/icons";
import { StatusChip } from "@/components/RideBits";
import type { HotspotCategory, TripDirection } from "@prisma/client";

// "My trips": everything coming up in ONE list, sorted by time, one card per
// ride. A trip that's already in a pool shows only as that pool (not twice).
// Things that need you (rate riders, answer join requests) come first.
export default async function MyTripsPage({ searchParams }: { searchParams: Promise<{ cancelled?: string }> }) {
  const user = await requireProfile();
  const { cancelled } = await searchParams;
  const now = new Date();
  const tz = user.school.timezone;
  // Close rides that have finished (gives +2 reliability, opens ratings).
  await completeFinishedPools(user.schoolId);

  const alertCount = await prisma.waitlistRequest.count({ where: { userId: user.id, isActive: true, notifiedAt: null } });
  const [upcoming, past, myPools, sentRequests, toRate] = await Promise.all([
    prisma.trip.findMany({
      where: { userId: user.id, status: { in: ["OPEN", "POOLED"] }, latestDeparture: { gte: now } },
      include: tripCardInclude,
      orderBy: { earliestDeparture: "asc" },
    }),
    prisma.trip.findMany({
      where: { userId: user.id, OR: [{ status: { in: ["COMPLETED", "CANCELLED", "EXPIRED"] } }, { latestDeparture: { lt: now } }] },
      include: tripCardInclude,
      orderBy: { earliestDeparture: "desc" },
      take: 20,
    }),
    // Live pools I'm an approved member of.
    prisma.pool.findMany({
      where: {
        status: { in: [...ACTIVE_POOL_STATUSES] },
        windowEnd: { gte: now },
        members: { some: { userId: user.id, status: "APPROVED" } },
      },
      include: poolInclude,
      orderBy: { windowStart: "asc" },
    }),
    // Requests I've sent that are still waiting.
    prisma.poolMember.findMany({
      where: { userId: user.id, status: "REQUESTED", pool: { status: { in: [...ACTIVE_POOL_STATUSES] }, windowEnd: { gte: now } } },
      include: {
        pool: { select: { id: true, placeName: true, direction: true, windowStart: true, pickupTime: true, hotspot: { select: { category: true } } } },
      },
    }),
    // Recently finished rides I haven't rated anyone in yet.
    prisma.pool.findMany({
      where: {
        status: "COMPLETED",
        completedAt: { gte: new Date(now.getTime() - RATING_DAYS * 86_400_000) },
        members: { some: { userId: user.id, status: "APPROVED" } },
        ratings: { none: { raterId: user.id } },
      },
      select: { id: true, placeName: true },
      take: 3,
    }),
  ]);

  const campus = { lat: user.school.campusLat, lng: user.school.campusLng };
  // Requests waiting for MY answer (I'm the organizer).
  const needsAnswer = myPools.filter((p) => p.creatorId === user.id && p.members.some((m) => m.status === "REQUESTED"));
  const realPools = myPools.filter((p) => approvedMembers(p).length >= 2);
  // Trips already riding in one of those pools: shown as the pool only.
  const inPool = new Set(realPools.flatMap((p) => approvedMembers(p).map((m) => m.tripId)));

  // One list, soonest first.
  type Item = { at: Date; key: string; card: React.ReactNode };
  const items: Item[] = [
    ...realPools.map((p) => ({
      at: p.pickupTime ?? p.windowStart,
      key: `pool-${p.id}`,
      card: <PoolCard home={user.school.shortName} pool={p} timeZone={tz} campus={campus} showDay isMember meId={user.id} />,
    })),
    ...sentRequests.map((r) => ({
      at: r.pool.pickupTime ?? r.pool.windowStart,
      key: `req-${r.id}`,
      card: <RequestCard pool={r.pool} tz={tz} home={user.school.shortName} />,
    })),
    ...upcoming
      .filter((t) => !inPool.has(t.id))
      .map((t) => ({ at: t.earliestDeparture, key: `trip-${t.id}`, card: <TripCard home={user.school.shortName} trip={t} timeZone={tz} isMine showDay /> })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());

  return (
    <div className="space-y-7 pt-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">My trips</h1>
        <Link href="/trips/new" className="btn-primary shrink-0 px-3 py-2">+ Post trip</Link>
      </div>

      {cancelled && <div className="rounded-2xl bg-stone-100 p-3 text-sm text-stone-700">Trip cancelled.</div>}

      {/* ── Things that need you, first ── */}
      {(toRate.length > 0 || needsAnswer.length > 0) && (
        <section className="space-y-2">
          <h2 className="section-title">Needs you</h2>
          {needsAnswer.map((p) => {
            const n = p.members.filter((m) => m.status === "REQUESTED").length;
            return (
              <ActionRow key={p.id} href={`/pools/${p.id}`} icon={<Ico as={UserPlus} />}>
                <strong>
                  {n} student{n === 1 ? " wants" : "s want"} to join
                </strong>{" "}
                your ride to {p.placeName}, {formatDayLabel(p.windowStart, tz).toLowerCase()}
              </ActionRow>
            );
          })}
          {toRate.map((p) => (
            <ActionRow key={p.id} href={`/pools/${p.id}#rate`} icon={<Ico as={Star} />}>
              <strong>Rate your riders</strong> from your ride to {p.placeName}
            </ActionRow>
          ))}
        </section>
      )}

      {/* ── Everything coming up ── */}
      <section className="space-y-3">
        <h2 className="section-title">Coming up</h2>
        {items.length === 0 ? (
          <div className="card space-y-3 py-8 text-center">
            <HeroIcon as={Car} className="text-stone-300" />
            <p className="font-semibold text-stone-800">No rides coming up</p>
            <p className="text-sm text-stone-600">Post where you&apos;re going and we&apos;ll find people to ride with.</p>
            <Link href="/trips/new" className="btn-primary">Post a trip</Link>
          </div>
        ) : (
          items.map((item) => <div key={item.key}>{item.card}</div>)
        )}
      </section>

      <Link href="/alerts" className="card flex items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-stone-100 text-stone-600">
          <Bell aria-hidden strokeWidth={1.75} className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-stone-900">Ride alerts</span>
          <span className="text-stone-600">
            {alertCount > 0 ? `${alertCount} active` : "Get told when someone posts a ride you want."}
          </span>
        </span>
        <ChevronRight aria-hidden className="size-4 shrink-0 text-stone-600" />
      </Link>

      {/* ── Past rides: a short, quiet list ── */}
      {past.length > 0 && (
        <section className="space-y-2">
          <h2 className="section-title text-stone-600">Past &amp; cancelled</h2>
          <ul className="card divide-y divide-stone-100 p-0">
            {past.map((t) => {
              const { from, to } = routeLabel(t.direction, t.placeName, user.school.shortName);
              const status = t.status === "CANCELLED" ? "Cancelled" : t.status === "COMPLETED" ? "Done" : "Ended";
              return (
                <li key={t.id}>
                  <Link href={`/trips/${t.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-stone-50">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-stone-900">
                        {from} → {to}
                      </span>
                      <span className="text-sm text-stone-600">
                        {formatDayLabel(t.earliestDeparture, tz)} · {formatTime(t.earliestDeparture, tz)}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm text-stone-600">{status}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

/** A tappable row for something that needs you: icon, sentence, arrow. */
function ActionRow({ href, icon, children }: { href: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <Link href={href} className="card flex items-center gap-3 border-amber-200 bg-amber-50/70 text-stone-900">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-amber-800">{icon}</span>
      <span className="min-w-0 flex-1">{children}</span>
      <ChevronRight aria-hidden className="size-4 shrink-0 text-amber-800/60" />
    </Link>
  );
}

/** A pool I asked to join, still waiting for the organizer. */
function RequestCard({
  pool,
  tz,
  home,
}: {
  home: string;
  pool: { id: string; placeName: string; direction: TripDirection; windowStart: Date; pickupTime: Date | null; hotspot: { category: HotspotCategory } | null };
  tz: string;
}) {
  const { from, to } = routeLabel(pool.direction, pool.placeName, home);
  const at = pool.pickupTime ?? pool.windowStart;
  return (
    <Link href={`/pools/${pool.id}`} className="card block py-3 transition hover:border-brand-300">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xl font-bold leading-tight tabular-nums text-stone-900">
          <span className="font-semibold text-stone-600">{formatDayLabel(at, tz)} · </span>{formatTime(at, tz)}
        </p>
        <StatusChip tone="waiting">Waiting for approval</StatusChip>
      </div>
      <p className="mt-0.5 font-semibold leading-snug text-stone-800">
        <CategoryIcon category={pool.hotspot?.category} className="mr-1.5 text-stone-600" />
        {from} → {to}
      </p>
      <p className="mt-2 text-stone-600">You asked to join. The organizer will let you know.</p>
    </Link>
  );
}
