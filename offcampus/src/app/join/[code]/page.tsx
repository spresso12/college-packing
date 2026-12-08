import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import { isInviteCode } from "@/lib/invites";
import { track } from "@/lib/track";
import { CategoryIcon } from "@/components/icons";

export const metadata = { title: "Join OffCampus", robots: { index: false } };

// Public landing page for invite links: /join/K7Q2MX4P
// Visitors aren't verified yet, so this only shows TOTALS (how many rides are
// going where), never names, times or any trip details.
export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (await getCurrentUser()) redirect("/board");
  if (!isInviteCode(code)) notFound();

  const invite = await prisma.invite.findUnique({
    where: { code },
    include: { school: true, createdBy: { select: { firstName: true } } },
  });
  if (!invite || !invite.isActive || !invite.school.isActive) notFound();
  const school = invite.school;
  await track(school.id, "invite_opened", { inviteId: invite.id });

  // Upcoming rides in the next 2 weeks, counted by hotspot (airports first).
  const now = new Date();
  const counts = await prisma.trip.groupBy({
    by: ["hotspotId"],
    where: {
      schoolId: school.id,
      status: { in: ["OPEN", "POOLED"] },
      hotspotId: { not: null },
      latestDeparture: { gte: now, lte: new Date(now.getTime() + 14 * 86_400_000) },
    },
    _count: { _all: true },
  });
  const hotspots = await prisma.hotspot.findMany({ where: { id: { in: counts.flatMap((c) => (c.hotspotId ? [c.hotspotId] : [])) } } });
  const rows = counts
    .map((c) => ({ hotspot: hotspots.find((h) => h.id === c.hotspotId)!, n: c._count._all }))
    .filter((r) => r.hotspot)
    .sort((a, b) => Number(b.hotspot.category === "AIRPORT") - Number(a.hotspot.category === "AIRPORT") || b.n - a.n)
    .slice(0, 5);
  const total = rows.reduce((sum, r) => sum + r.n, 0);

  return (
    <div className="space-y-6 pt-8">
      <section className="space-y-3">
        <p className="text-sm font-semibold text-brand-600">
          {invite.createdBy?.firstName && !invite.label ? `${invite.createdBy.firstName} invited you` : `For ${school.shortName} students`}
        </p>
        <h1 className="text-3xl font-extrabold leading-tight tracking-tight">
          Split rides to the airport with other {school.shortName} students.
        </h1>
        <p className="text-stone-600">
          Post your trip, get matched with verified students leaving at the same time, and share one Uber or Lyft.
        </p>
      </section>

      {total > 0 && (
        <section className="card space-y-2">
          <h2 className="font-semibold">Rides posted for the next 2 weeks</h2>
          <ul className="space-y-1 text-sm">
            {rows.map((r) => (
              <li key={r.hotspot.id} className="flex justify-between">
                <span><CategoryIcon category={r.hotspot.category} className="mr-1" />{r.hotspot.name}</span>
                <span className="font-semibold">{r.n} {r.n === 1 ? "ride" : "rides"}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Link href={`/signin?invite=${code}`} className="btn-primary w-full text-base">
        Join with your @{school.emailDomain} email
      </Link>
      <p className="text-center text-sm text-stone-600">Verified students only. 18+.</p>
    </div>
  );
}
