import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireProfile } from "@/lib/session";
import { listHotspots } from "@/lib/hotspots";
import { addDays, formatDayLabel, isDateString, localDateString, zonedToUtc } from "@/lib/time";
import { blockedUserIds, sortForBoard, tripCardInclude } from "@/lib/trips";
import { TripCard } from "@/components/TripCard";
import { PoolCard } from "@/components/PoolCard";
import type { CarSize } from "@/lib/vehicle";
import { compatibleTrips, myOpenTrips, openPools } from "@/lib/match-queries";
import { approvedTrips } from "@/lib/pools";
import { poolVisibleTo, visibleTripsWhere } from "@/lib/visibility";
import type { Trip } from "@prisma/client";
import { Bell, Car, Plane } from "lucide-react";
import { Ico, HeroIcon } from "@/components/icons";
import { AirportPrompt } from "./AirportPrompt";

type Filters = { to?: string; date?: string; dir?: string };

// "Find a ride" (the Rides tab; the URL is still /board): upcoming trips from students at your school.
// Filters live in the URL (?to=sfo&date=2026-12-12&dir=FROM_CAMPUS) so they're shareable.
export default async function BoardPage({ searchParams }: { searchParams: Promise<Filters & { blocked?: string; welcome?: string }> }) {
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

  // ── Build the database filter from the URL ──
  // Who may see what (blocks, women-only, Uber-only): see lib/visibility.ts.
  const where: Prisma.TripWhereInput = visibleTripsWhere(user, blocked, now);
  if (filters.to === "other") {
    where.hotspotId = null;
  } else if (filters.to) {
    const h = hotspots.find((x) => x.slug === filters.to);
    if (h) where.hotspotId = h.id;
  }
  if (filters.dir === "FROM_CAMPUS" || filters.dir === "TO_CAMPUS") {
    where.direction = filters.dir;
  }
  if (filters.date && isDateString(filters.date)) {
    // Trips whose window overlaps that day (in the school's timezone).
    const dayStart = zonedToUtc(filters.date, "00:00", tz);
    const dayEnd = zonedToUtc(addDays(filters.date, 1), "00:00", tz);
    where.earliestDeparture = { lt: dayEnd };
    where.latestDeparture = { gte: dayStart > now ? dayStart : now };
  }

  const trips = sortForBoard(
    await prisma.trip.findMany({ where, include: tripCardInclude, orderBy: { earliestDeparture: "asc" }, take: 100 }),
    school.breakModeOn,
  );

  // Open pools (2+ riders, seats left), with the same filters applied.
  const filterHotspotId = filters.to && filters.to !== "other" ? hotspots.find((h) => h.slug === filters.to)?.id : undefined;
  const dayRange =
    filters.date && isDateString(filters.date)
      ? { start: zonedToUtc(filters.date, "00:00", tz), end: zonedToUtc(addDays(filters.date, 1), "00:00", tz) }
      : null;
  const pools = sortForBoard(
    (await openPools(user.schoolId, user.id))
      .filter((p) => poolVisibleTo(user, p))
      .filter((p) => (filters.to === "other" ? p.hotspotId === null : !filterHotspotId || p.hotspotId === filterHotspotId))
      .filter((p) => !(filters.dir === "FROM_CAMPUS" || filters.dir === "TO_CAMPUS") || p.direction === filters.dir)
      .filter((p) => !dayRange || (p.windowStart < dayRange.end && p.windowEnd >= dayRange.start))
      .map((p) => ({ ...p, earliestDeparture: p.pickupTime ?? p.windowStart })),
    school.breakModeOn,
  );

  // "Fits your trip": rides that one of my open trips could join.
  const fitsMine = (groupTrips: Trip[], size: CarSize = "STANDARD") => compatibleTrips(myTrips, groupTrips, size).length > 0;

  // Everything under day headings ("Today", "Tomorrow", "Sat, Dec 12"):
  // groups (students already riding together) and single trips mixed, in
  // time order. In break mode, airport rides come first in their own sections.
  type Item = { kind: "trip"; trip: (typeof trips)[number] } | { kind: "pool"; pool: (typeof pools)[number] };
  const items = sortForBoard(
    [
      ...trips.map((trip) => ({ earliestDeparture: trip.earliestDeparture, hotspot: trip.hotspot, item: { kind: "trip", trip } as Item })),
      ...pools.map((pool) => ({ earliestDeparture: pool.earliestDeparture, hotspot: pool.hotspot, item: { kind: "pool", pool } as Item })),
    ],
    school.breakModeOn,
  );
  const groups: { title: string; items: Item[] }[] = [];
  for (const { earliestDeparture, hotspot, item } of items) {
    const title =
      school.breakModeOn && hotspot?.category === "AIRPORT"
        ? `Airport rides · ${formatDayLabel(earliestDeparture, tz, now)}`
        : formatDayLabel(earliestDeparture, tz, now);
    const last = groups[groups.length - 1];
    if (last?.title === title) last.items.push(item);
    else groups.push({ title, items: [item] });
  }

  // For the welcome card: the next few airport rides.
  const airportTrips = filters.welcome
    ? trips.filter((t) => t.hotspot?.category === "AIRPORT" && t.userId !== user.id).sort((a, b) => a.earliestDeparture.getTime() - b.earliestDeparture.getTime()).slice(0, 3)
    : [];

  const hasFilters = Boolean(filters.to || filters.date || filters.dir);
  // "Get a ride alert" keeps the current filters (place, day, direction).
  const alertParams = new URLSearchParams();
  if (filters.to && filters.to !== "other") alertParams.set("to", filters.to);
  if (filters.date) alertParams.set("date", filters.date);
  if (filters.dir) alertParams.set("dir", filters.dir);
  const alertLink = `/alerts${alertParams.size ? `?${alertParams}` : ""}`;

  return (
    <div className="space-y-7 pt-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Find a ride</h1>
        <Link href="/trips/new" className="btn-primary shrink-0 px-3 py-2">+ Post trip</Link>
      </div>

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
            <Link href="/trips/new" className="btn-primary py-2">Post a trip</Link>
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

      {school.breakModeOn && (
        <div className="rounded-2xl border border-sandstone/60 bg-sandstone-light p-3 text-sm text-stone-800">
          <Ico as={Plane} className="mr-1" /><strong>Break mode:</strong> airport rides first. Post your flight early.
        </div>
      )}

      {/* Filters: a plain GET form, so they show up in the URL */}
      <form className="card grid grid-cols-2 gap-2 p-3" method="get">
        <select name="to" defaultValue={filters.to ?? ""} className="input col-span-2 py-2 text-sm" aria-label="Destination">
          <option value="">All destinations</option>
          {hotspots.map((h) => (
            <option key={h.id} value={h.slug}>{h.name}</option>
          ))}
          <option value="other">Other places</option>
        </select>
        <input
          type="date"
          name="date"
          defaultValue={filters.date ?? ""}
          min={localDateString(now, tz)}
          className="input py-2 text-sm"
          aria-label="Date"
        />
        <select name="dir" defaultValue={filters.dir ?? ""} className="input py-2 text-sm" aria-label="Direction">
          <option value="">Both ways</option>
          <option value="FROM_CAMPUS">Leaving campus</option>
          <option value="TO_CAMPUS">Back to campus</option>
        </select>
        <button type="submit" className="btn-secondary col-span-2 py-2">Filter</button>
        {hasFilters && (
          <Link href="/board" className="col-span-2 text-center text-sm text-stone-600 underline">Clear filters</Link>
        )}
      </form>

      {groups.length === 0 ? (
        <div className="card space-y-3 py-8 text-center">
          <HeroIcon as={Car} className="text-stone-600" />
          <p className="font-semibold">{hasFilters ? "No trips match those filters" : "No upcoming trips yet"}</p>
          <Link href="/trips/new" className="btn-primary">Post a trip</Link>
          <p className="text-sm">
            or <Link href={alertLink} className="font-semibold text-brand-600 underline">get a ride alert</Link> when someone does
          </p>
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

      {groups.length > 0 && (
        <Link href={alertLink} className="card flex items-center justify-between text-sm">
          <span>
            <span className="block font-semibold"><Ico as={Bell} className="mr-1" />Don&apos;t see your ride?</span>
            <span className="text-stone-600">Get an alert when someone posts it.</span>
          </span>
          <span aria-hidden>→</span>
        </Link>
      )}
    </div>
  );
}
