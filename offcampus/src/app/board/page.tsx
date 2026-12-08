import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireProfile } from "@/lib/session";
import { listHotspots } from "@/lib/hotspots";
import { formatDayLabel } from "@/lib/time";
import { blockedUserIds, sortForBoard, tripCardInclude } from "@/lib/trips";
import { TripCard } from "@/components/TripCard";
import { PoolCard } from "@/components/PoolCard";
import type { CarSize } from "@/lib/vehicle";
import { compatibleTrips, myOpenTrips, openPools } from "@/lib/match-queries";
import { approvedTrips } from "@/lib/pools";
import { poolVisibleTo, visibleTripsWhere } from "@/lib/visibility";
import type { Trip } from "@prisma/client";
import { Car } from "lucide-react";
import { HeroIcon } from "@/components/icons";
import { AirportPrompt } from "./AirportPrompt";
import { NewRideForm, type NewRideParams } from "@/app/trips/new/NewRideForm";

// The Rides tab (the URL is /board). One place for everything:
//   1. "Where are you going?": fill in your ride. It shows rides you could
//      join right away; if there's none, you post yours (TripForm).
//   2. Every upcoming ride at your school, soonest first, to look around.
// Links can prefill the form: /board?to=sfo&date=2026-12-12&earliest=09:00&latest=11:00
export default async function BoardPage({
  searchParams,
}: {
  searchParams: Promise<NewRideParams & { blocked?: string; welcome?: string }>;
}) {
  const user = await requireProfile();
  const school = user.school;
  const tz = school.timezone;
  const filters = await searchParams;
  const now = new Date();

  const [hotspots, blocked, myTrips] = await Promise.all([
    listHotspots(user.schoolId),
    blockedUserIds(user.id),
    myOpenTrips(user.id),
  ]);

  // ── Which trips you can see ──
  // Who may see what (blocks, women-only, Uber-only): see lib/visibility.ts.
  const where: Prisma.TripWhereInput = visibleTripsWhere(user, blocked, now);

  const trips = sortForBoard(
    await prisma.trip.findMany({ where, include: tripCardInclude, orderBy: { earliestDeparture: "asc" }, take: 100 }),
  );

  // Open pools (2+ riders, seats left).
  const pools = sortForBoard(
    (await openPools(user.schoolId, user.id))
      .filter((p) => poolVisibleTo(user, p))
      .map((p) => ({ ...p, earliestDeparture: p.pickupTime ?? p.windowStart })),
  );

  // "Fits your trip": rides that one of my open trips could join.
  const fitsMine = (groupTrips: Trip[], size: CarSize = "STANDARD") => compatibleTrips(myTrips, groupTrips, size).length > 0;

  // Everything under day headings ("Today", "Tomorrow", "Sat, Dec 12"):
  // groups (students already riding together) and single trips mixed, in
  // time order.
  type Item = { kind: "trip"; trip: (typeof trips)[number] } | { kind: "pool"; pool: (typeof pools)[number] };
  const items = sortForBoard(
    [
      ...trips.map((trip) => ({ earliestDeparture: trip.earliestDeparture, item: { kind: "trip", trip } as Item })),
      ...pools.map((pool) => ({ earliestDeparture: pool.earliestDeparture, item: { kind: "pool", pool } as Item })),
    ],
  );
  const groups: { title: string; items: Item[] }[] = [];
  for (const { earliestDeparture, item } of items) {
    const title = formatDayLabel(earliestDeparture, tz, now);
    const last = groups[groups.length - 1];
    if (last?.title === title) last.items.push(item);
    else groups.push({ title, items: [item] });
  }

  // For the welcome card: the next few airport rides.
  const airportTrips = filters.welcome
    ? trips.filter((t) => t.hotspot?.category === "AIRPORT" && t.userId !== user.id).sort((a, b) => a.earliestDeparture.getTime() - b.earliestDeparture.getTime()).slice(0, 3)
    : [];

  return (
    <div className="space-y-7 pt-4">
      <h1 className="text-2xl font-bold">Find a ride</h1>

      {filters.welcome && (
        // First visit after signing up: show the airport rides right away.
        <section className="card space-y-3 border-brand-300 bg-brand-50/60">
          <div>
            <h2 className="text-lg font-bold">Welcome, {user.firstName}!</h2>
            <p className="text-sm text-stone-700">
              {airportTrips.length > 0
                ? "Next airport rides. Going too? Post your trip and we'll match you."
                : "Post your next airport trip and we'll match you."}
            </p>
          </div>
          {airportTrips.map((trip) => (
            <TripCard home={school.shortName} key={trip.id} trip={trip} timeZone={tz} isMine={false} showDay campus={{ lat: school.campusLat, lng: school.campusLng }} />
          ))}
          <div className="grid grid-cols-2 gap-2">
            <a href="#ride-form" className="btn-primary py-2">Enter your ride</a>
            <Link href="/invite" className="btn-secondary py-2">Invite friends</Link>
          </div>
        </section>
      )}

      {/* At an airport right now? Offer Near me (only if location is already allowed). */}
      <AirportPrompt
        home={school.shortName}
        airports={hotspots.filter((h) => h.category === "AIRPORT").map((h) => ({ name: h.name, lat: h.lat, lng: h.lng }))}
      />

      {filters.blocked && (
        <div className="rounded-2xl bg-stone-100 p-3 text-sm">Blocked. You won&apos;t see each other. Undo it in your profile.</div>
      )}

      {/* 1. Your ride: join one that's already going, or post yours. */}
      <section id="ride-form" className="card scroll-mt-20 space-y-4">
        <h2 className="text-lg font-bold">Where are you going?</h2>
        <NewRideForm user={user} params={filters} />
      </section>

      {/* 2. Everything coming up, to look around. */}
      {/* A bigger heading than the day titles below, so it reads as their parent.
          (No negative margin: that pulled it on top of the first day's title.) */}
      <h2 className="text-xl font-bold text-stone-900">All upcoming rides</h2>

      {groups.length === 0 ? (
        <div className="card space-y-3 py-8 text-center">
          <HeroIcon as={Car} className="text-stone-600" />
          <p className="font-semibold">No upcoming rides yet</p>
          <p className="text-sm text-stone-600">Be the first: enter your ride above. We&apos;ll tell you when someone matches.</p>
        </div>
      ) : (
        groups.map((group) => (
          <section key={group.title} className="space-y-3">
            <h2 className="section-title">{group.title}</h2>
            {group.items.map((item) =>
              item.kind === "pool" ? (
                <PoolCard
                  home={school.shortName}
                  key={item.pool.id}
                  pool={item.pool}
                  timeZone={tz}
                  campus={{ lat: school.campusLat, lng: school.campusLng }}
                  isMember={item.pool.members.some((m) => m.userId === user.id && m.status === "APPROVED")}
                  meId={user.id}
                  note={
                    !item.pool.members.some((m) => m.userId === user.id) && fitsMine(approvedTrips(item.pool), item.pool.carSize)
                      ? "Fits your trip"
                      : undefined
                  }
                />
              ) : (
                <TripCard
                  home={school.shortName}
                  key={item.trip.id}
                  trip={item.trip}
                  timeZone={tz}
                  isMine={item.trip.userId === user.id}
                  campus={{ lat: school.campusLat, lng: school.campusLng }}
                  note={item.trip.userId !== user.id && fitsMine([item.trip]) ? "Fits your trip" : undefined}
                />
              ),
            )}
          </section>
        ))
      )}

    </div>
  );
}
