import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireProfile } from "@/lib/session";
import { tripCardInclude } from "@/lib/trips";
import { TripCard } from "@/components/TripCard";

export default async function MyTripsPage({ searchParams }: { searchParams: Promise<{ cancelled?: string }> }) {
  const user = await requireProfile();
  const { cancelled } = await searchParams;
  const now = new Date();
  const tz = user.school.timezone;

  const [upcoming, past] = await Promise.all([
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
  ]);

  return (
    <div className="space-y-5 pt-4">
      <div className="flex items-end justify-between">
        <h1 className="text-2xl font-bold">My trips</h1>
        <Link href="/trips/new" className="btn-primary px-3 py-2">+ Post trip</Link>
      </div>

      {cancelled && <div className="rounded-2xl bg-slate-100 p-3 text-sm">Trip cancelled.</div>}

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-slate-500">Upcoming</h2>
        {upcoming.length === 0 ? (
          <div className="card text-sm text-slate-600">
            No upcoming trips. <Link href="/trips/new" className="font-semibold text-indigo-600">Post one</Link>
          </div>
        ) : (
          upcoming.map((t) => <TripCard key={t.id} trip={t} timeZone={tz} isMine showDay />)
        )}
      </section>

      {past.length > 0 && (
        <section className="space-y-2 opacity-70">
          <h2 className="text-sm font-semibold text-slate-500">Past &amp; cancelled</h2>
          {past.map((t) => (
            <TripCard key={t.id} trip={t} timeZone={tz} isMine showDay />
          ))}
        </section>
      )}
    </div>
  );
}
