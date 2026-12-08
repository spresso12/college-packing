import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireProfile } from "@/lib/session";
import { tripCardInclude } from "@/lib/trips";
import { TripCard } from "@/components/TripCard";
import { PoolCard } from "@/components/PoolCard";
import { ACTIVE_POOL_STATUSES, approvedMembers, poolInclude } from "@/lib/pools";
import { formatDayLabel } from "@/lib/time";
import { completeFinishedPools, RATING_DAYS } from "@/lib/rides";
import { Bell, Flag, Hourglass, UserPlus } from "lucide-react";
import { Ico } from "@/components/icons";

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
      include: { pool: { select: { id: true, placeName: true, windowStart: true } } },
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

  return (
    <div className="space-y-5 pt-4">
      <div className="flex items-end justify-between">
        <h1 className="text-2xl font-bold">My trips</h1>
        <Link href="/trips/new" className="btn-primary px-3 py-2">+ Post trip</Link>
      </div>

      {cancelled && <div className="rounded-2xl bg-stone-100 p-3 text-sm">Trip cancelled.</div>}

      {toRate.map((p) => (
        <Link key={p.id} href={`/pools/${p.id}#rate`} className="card block border-emerald-300 bg-emerald-50 text-sm">
          <Ico as={Flag} className="mr-1" />How was your ride to {p.placeName}? <span className="font-semibold text-emerald-800">Rate your riders →</span>
        </Link>
      ))}

      {needsAnswer.map((p) => {
        const n = p.members.filter((m) => m.status === "REQUESTED").length;
        return (
          <Link key={p.id} href={`/pools/${p.id}`} className="card block border-amber-300 bg-amber-50 text-sm">
            <Ico as={UserPlus} className="mr-1" />{n} student{n === 1 ? " wants" : "s want"} to join your ride to {p.placeName} ({formatDayLabel(p.windowStart, tz)}).{" "}
            <span className="font-semibold text-amber-800">Review →</span>
          </Link>
        );
      })}

      {realPools.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-stone-500">My pools</h2>
          {realPools.map((p) => (
            <PoolCard key={p.id} pool={p} timeZone={tz} campus={campus} showDay isMember />
          ))}
        </section>
      )}

      {sentRequests.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-stone-500">Waiting for approval</h2>
          {sentRequests.map((r) => (
            <Link key={r.id} href={`/pools/${r.pool.id}`} className="card block text-sm">
              <Ico as={Hourglass} className="mr-1" />Pool to {r.pool.placeName} · {formatDayLabel(r.pool.windowStart, tz)} <span className="text-brand-600">View →</span>
            </Link>
          ))}
        </section>
      )}

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-stone-500">Upcoming trips</h2>
        {upcoming.length === 0 ? (
          <div className="card text-sm text-stone-600">
            No upcoming trips. <Link href="/trips/new" className="font-semibold text-brand-600">Post one</Link>
          </div>
        ) : (
          upcoming.map((t) => <TripCard key={t.id} trip={t} timeZone={tz} isMine showDay />)
        )}
      </section>

      <Link href="/alerts" className="card flex items-center justify-between text-sm">
        <span>
          <span className="block font-semibold"><Ico as={Bell} className="mr-1" />Ride alerts</span>
          <span className="text-stone-600">
            {alertCount > 0 ? `${alertCount} active` : "Get told when someone posts a ride you want."}
          </span>
        </span>
        <span aria-hidden>→</span>
      </Link>

      {past.length > 0 && (
        <section className="space-y-2 opacity-70">
          <h2 className="text-sm font-semibold text-stone-500">Past &amp; cancelled</h2>
          {past.map((t) => (
            <TripCard key={t.id} trip={t} timeZone={tz} isMine showDay />
          ))}
        </section>
      )}
    </div>
  );
}
