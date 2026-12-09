import { NEAR_ME_ENABLED } from "@/lib/features";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { completeFinishedPools } from "@/lib/rides";
import { requireProfile } from "@/lib/session";
import { listHotspots } from "@/lib/hotspots";
import { blockedUserIds, sortForBoard, tripCardInclude } from "@/lib/trips";
import { TripCard } from "@/components/TripCard";
import { PoolCard } from "@/components/PoolCard";
import type { CarSize } from "@/lib/vehicle";
import { compatibleTrips, myOpenTrips, openPools } from "@/lib/match-queries";
import { approvedTrips } from "@/lib/pools";
import { poolVisibleTo, visibleTripsWhere } from "@/lib/visibility";
import type { Trip } from "@prisma/client";
import { AirportPrompt } from "./AirportPrompt";
import { CircleCheck } from "lucide-react";
import { Ico } from "@/components/icons";
import { NewRideForm, type NewRideParams } from "@/app/trips/new/NewRideForm";

// The Rides tab (the URL is /board). One place for everything:
//   1. "Where are you going?": fill in your ride. It shows rides you could
//      join right away; if there's none, you post yours (TripForm).
//   2. Rides that fit a trip you've already posted (only those: there's no
//      list of every ride at school, just the ones relevant to you).
// Links can prefill the form: /board?to=sfo&date=2026-12-12&earliest=09:00&latest=11:00
export default async function BoardPage({
  searchParams,
}: {
  searchParams: Promise<NewRideParams & { blocked?: string; welcome?: string; left?: string; withdrawn?: string }>;
}) {
  const user = await requireProfile();
  await completeFinishedPools(user.schoolId); // never list a ride that has already left
  const school = user.school;
  const tz = school.timezone;
  const filters = await searchParams;
  const now = new Date();

  const [hotspots, blocked, myTrips] = await Promise.all([
    listHotspots(user.schoolId),
    blockedUserIds(user.id),
    myOpenTrips(user.id),
  ]);

  // ── Rides that fit one of your posted trips ──
  // Nothing to compare against until you've posted a trip, so skip the lookups.
  // Who may see what (blocks, women-only, Uber-only): see lib/visibility.ts.
  const fitsMine = (groupTrips: Trip[], size: CarSize = "STANDARD") => compatibleTrips(myTrips, groupTrips, size).length > 0;
  const [trips, pools] =
    myTrips.length === 0
      ? [[], []]
      : await Promise.all([
          prisma.trip.findMany({
            where: visibleTripsWhere(user, blocked, now),
            include: tripCardInclude,
            orderBy: { earliestDeparture: "asc" },
            take: 100,
          }),
          openPools(user.schoolId, user.id),
        ]);

  type Item = { kind: "trip"; trip: (typeof trips)[number] } | { kind: "pool"; pool: (typeof pools)[number] };
  const items = sortForBoard([
    ...trips
      .filter((trip) => trip.userId !== user.id && fitsMine([trip]))
      .map((trip) => ({ earliestDeparture: trip.earliestDeparture, item: { kind: "trip", trip } as Item })),
    ...pools
      .filter((pool) => poolVisibleTo(user, pool))
      .filter((pool) => !pool.members.some((m) => m.userId === user.id)) // already yours: see My trips
      .filter((pool) => fitsMine(approvedTrips(pool), pool.carSize))
      .map((pool) => ({ earliestDeparture: pool.pickupTime ?? pool.windowStart, item: { kind: "pool", pool } as Item })),
  ]);

  return (
    <div className="space-y-7 pt-4">
      <h1 className="text-2xl font-bold">Find a ride</h1>

      {/* Right after leaving a ride (or withdrawing a request): say clearly that it worked. */}
      {(filters.left || filters.withdrawn) && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900" role="status">
          <p className="font-semibold">
            <Ico as={CircleCheck} className="mr-1" />
            {filters.left ? "You've left the ride" : "Request withdrawn"}
          </p>
          <p className="mt-1">
            {filters.left
              ? "You're no longer in that group, and they've been told why. We also emailed you a confirmation. You can look for another ride below."
              : "You're no longer asking to join that ride. You can look for another ride below."}
          </p>
        </div>
      )}

      {filters.welcome && (
        // First visit after signing up: show the airport rides right away.
        <section className="card space-y-3 border-brand-300 bg-brand-50/60">
          <div>
            <h2 className="text-lg font-bold">Welcome, {user.firstName}!</h2>
            <p className="text-sm text-stone-700">Enter where you&apos;re going and when. We&apos;ll show you anyone already going your way.</p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <a href="#ride-form" className="btn-primary py-2">Enter your ride</a>
            <Link href="/invite" className="btn-secondary py-2">Invite friends</Link>
          </div>
        </section>
      )}

      {/* At an airport right now? Offer Near me (only if location is already allowed). */}
      {NEAR_ME_ENABLED && (
        <AirportPrompt
          home={school.shortName}
          airports={hotspots.filter((h) => h.category === "AIRPORT").map((h) => ({ name: h.name, lat: h.lat, lng: h.lng }))}
        />
      )}

      {/* 1. Your ride: join one that's already going, or post yours. */}
      <section id="ride-form" className="card scroll-mt-20 space-y-4">
        <h2 className="text-lg font-bold">Where are you going?</h2>
        <NewRideForm user={user} params={filters} />
      </section>

      {/* 2. Only rides relevant to you: ones that fit a trip you've posted. */}
      {items.length > 0 && (
        <section className="space-y-3">
          <div>
            <h2 className="text-xl font-bold text-stone-900">Rides that fit your trips</h2>
            <p className="text-sm text-stone-600">Going the same way as a ride you posted, at the same time.</p>
          </div>
          {items.map(({ item }) =>
            item.kind === "pool" ? (
              <PoolCard
                home={school.shortName}
                key={item.pool.id}
                pool={item.pool}
                timeZone={tz}
                isMember={false}
                meId={user.id}
                showDay
              />
            ) : (
              <TripCard
                home={school.shortName}
                key={item.trip.id}
                trip={item.trip}
                timeZone={tz}
                isMine={false}
                showDay
              />
            ),
          )}
        </section>
      )}

    </div>
  );
}
