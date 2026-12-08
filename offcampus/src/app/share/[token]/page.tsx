// Public "follow my trip" page for a friend or family member. No sign-in.
// Shows only what a friend needs, and nothing once the link is turned off
// or 12 hours after the ride.
import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { formatDayLabel, formatTime, formatWindow } from "@/lib/time";
import { routeLabel } from "@/lib/trips";
import { shareLinkActive } from "@/lib/rides";
import { Clock, Link2, MapPin, Square, SquareCheck, Users } from "lucide-react";
import { Ico, HeroIcon } from "@/components/icons";

// Keep these pages out of search engines.
export const metadata: Metadata = { title: "Trip status · OffCampus", robots: { index: false, follow: false } };

export default async function SharePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const member = await prisma.poolMember.findUnique({
    where: { shareToken: token },
    include: {
      user: { select: { firstName: true } },
      pool: {
        include: {
          school: { select: { shortName: true, campusLabel: true, timezone: true } },
          members: { where: { status: "APPROVED" }, select: { userId: true, user: { select: { firstName: true } } } },
        },
      },
    },
  });

  if (!member || member.status !== "APPROVED" || !shareLinkActive(member.pool)) {
    return (
      <div className="card mt-6 space-y-2 py-8 text-center">
        <HeroIcon as={Link2} />
        <h1 className="text-xl font-bold">This link isn&apos;t active</h1>
        <p className="text-sm text-stone-600">The rider turned sharing off, or the trip ended more than 12 hours ago.</p>
      </div>
    );
  }

  const { pool } = member;
  const tz = pool.school.timezone;
  const { from, to } = routeLabel(pool.direction, pool.placeName);
  const others = pool.members.filter((m) => m.userId !== member.userId).map((m) => m.user.firstName);
  const name = member.user.firstName ?? "Your friend";
  const steps = [
    { done: pool.status === "BOOKED" || pool.status === "COMPLETED", label: "Ride booked" },
    { done: Boolean(member.pickupConfirmedAt), label: member.pickupConfirmedAt ? `Picked up at ${formatTime(member.pickupConfirmedAt, tz)}` : "Picked up" },
    { done: Boolean(member.arrivedAt), label: member.arrivedAt ? `Arrived safely at ${formatTime(member.arrivedAt, tz)}` : "Arrived safely" },
  ];

  return (
    <div className="space-y-4 pt-4">
      <div>
        <p className="text-sm text-stone-600">Trip status</p>
        <h1 className="text-2xl font-bold">{name}&apos;s ride</h1>
        <p className="text-stone-700">
          {from === "Campus" ? pool.school.campusLabel : from} → {to === "Campus" ? pool.school.campusLabel : to}
        </p>
      </div>

      <section className="card space-y-2 text-sm">
        <p>
          <Ico as={Clock} className="mr-1" />{pool.pickupTime
            ? `Pickup ${formatDayLabel(pool.pickupTime, tz)} at ${formatTime(pool.pickupTime, tz)}`
            : `Leaving ${formatDayLabel(pool.windowStart, tz)}, ${formatWindow(pool.windowStart, pool.windowEnd, tz)}`}
        </p>
        {pool.pickupSpot && <p><Ico as={MapPin} className="mr-1" />Pickup at {pool.pickupSpot}</p>}
        <p>
          <Ico as={Users} className="mr-1" />Sharing an Uber/Lyft with {others.length} other verified {pool.school.shortName} student{others.length === 1 ? "" : "s"}
          {others.length > 0 && `: ${others.join(", ")}`}
        </p>
      </section>

      <section className="card space-y-2 text-sm">
        <h2 className="font-semibold">Check-ins</h2>
        <ol className="space-y-1">
          {steps.map((s) => (
            <li key={s.label} className={s.done ? "text-emerald-700" : "text-stone-600"}>
              <Ico as={s.done ? SquareCheck : Square} className="mr-1" />{s.label}
            </li>
          ))}
        </ol>
        <p className="hint">Refresh this page for updates.</p>
      </section>

      <p className="rounded-2xl bg-red-50 p-3 text-sm text-red-800">
        Worried? Call {name} first. If you think they&apos;re in danger, call <a href="tel:911" className="font-semibold underline">911</a>.
      </p>
      <p className="text-center text-sm text-stone-600">OffCampus helps students share rides. It doesn&apos;t provide transportation.</p>
    </div>
  );
}
