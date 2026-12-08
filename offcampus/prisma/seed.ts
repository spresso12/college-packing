// Seed script: fills the database with schools, hotspots, and (in development)
// some fake sample students so the app doesn't look empty.
//
// Run with:  npm run db:seed
// It's safe to run more than once: it updates existing rows instead of duplicating.

import { PrismaClient, type TripDirection } from "@prisma/client";
import { SCHOOLS, type CampusSpotConfig } from "./schools";
import { addDays, localDateString, zonedToUtc } from "../src/lib/time";
import { intersectWindows, windowOf } from "../src/lib/matching";
import { estimateFare } from "../src/lib/cost";
import { haversineKm } from "../src/lib/geo";
import { addToCluster, pickLabel } from "../src/lib/clustering";

const prisma = new PrismaClient();

const SAMPLE_EMAIL_DOMAIN = "sample.offcampus.invalid";

// Sample students use an `.invalid` email domain, which can never receive
// mail, so nobody can ever sign in as them.
const SAMPLE_STUDENTS = [
  { first: "Maya", year: "2027", bio: "CS + piano. Usually flying out of SFO.", color: "#6366f1", payApps: ["UBER", "VENMO"] },
  { first: "Jordan", year: "2028", bio: "Econ. Weekend trips to the city.", color: "#0ea5e9", payApps: ["UBER", "VENMO", "CASH_APP"] },
  { first: "Priya", year: "2026", bio: "Bioengineering. Santa Cruz beach person.", color: "#10b981", payApps: ["UBER", "LYFT", "ZELLE"] },
  { first: "Diego", year: "2029", bio: "Frosh in Wilbur. Going home to LA a lot.", color: "#f59e0b", payApps: ["LYFT", "VENMO"] },
  { first: "Sam", year: "Grad", bio: "PhD student in MS&E.", color: "#ef4444", payApps: ["UBER", "ZELLE"] },
] as const;

// Builds a simple colored circle with the person's initial, as an image URL.
function avatarDataUrl(letter: string, color: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160">
    <rect width="160" height="160" fill="${color}"/>
    <text x="80" y="104" font-size="72" font-family="sans-serif" fill="white" text-anchor="middle">${letter}</text>
  </svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

async function seedSchools() {
  for (const cfg of SCHOOLS) {
    const { hotspots, campusSpots, retiredSpots: _retired, ...schoolFields } = cfg;

    const school = await prisma.school.upsert({
      where: { slug: cfg.slug },
      update: schoolFields,
      create: schoolFields,
    });

    for (const h of hotspots) {
      const data = {
        name: h.name,
        address: h.address,
        category: h.category,
        lat: h.lat,
        lng: h.lng,
        servedByShuttle: h.servedByShuttle ?? false,
        sortOrder: h.sortOrder ?? 100,
      };
      const hotspot = await prisma.hotspot.upsert({
        where: { schoolId_slug: { schoolId: school.id, slug: h.slug } },
        // Don't overwrite edits an admin made in the app; only fill in new hotspots.
        update: {},
        create: { ...data, terminals: h.terminals ?? [], slug: h.slug, schoolId: school.id, source: "SEEDED" },
      });
      // Older databases: add the street address if it's missing.
      if (!hotspot.address && h.address) await prisma.hotspot.update({ where: { id: hotspot.id }, data: { address: h.address } });
      // Older databases: add terminals to airports that don't have any yet.
      if (h.terminals?.length && hotspot.terminals.length === 0) {
        await prisma.hotspot.update({ where: { id: hotspot.id }, data: { terminals: h.terminals } });
      }
    }

    // Meeting spots: on campus, and at destinations (for rides back).
    for (const spot of campusSpots) await upsertSpot(school.id, spot, null);
    let destinationSpots = 0;
    for (const h of hotspots) {
      if (!h.meetingSpots?.length) continue;
      const hotspot = await prisma.hotspot.findUniqueOrThrow({ where: { schoolId_slug: { schoolId: school.id, slug: h.slug } } });
      for (const spot of h.meetingSpots) await upsertSpot(school.id, spot, hotspot.id);
      destinationSpots += h.meetingSpots.length;
    }
    // Retired spots (e.g. no road in front) are hidden, unless an admin checked them.
    if (cfg.retiredSpots?.length) {
      await prisma.campusSpot.updateMany({
        where: { schoolId: school.id, slug: { in: cfg.retiredSpots }, checkedAt: null },
        data: { isActive: false },
      });
    }

    console.log(`✓ ${school.name}: ${hotspots.length} hotspots, ${campusSpots.length} campus meeting spots, ${destinationSpots} at destinations`);
  }
}

/**
 * Creates a meeting spot, or updates it from the config.
 * Once an admin marks a spot "checked" in /admin/spots, the seed leaves it
 * alone, so a verified pin is never overwritten by the file.
 */
async function upsertSpot(schoolId: string, spot: CampusSpotConfig, hotspotId: string | null) {
  const { slug, ...fields } = spot;
  const data = {
    ...fields,
    meetNote: spot.meetNote ?? null,
    street: spot.street ?? null,
    sortOrder: spot.sortOrder ?? 100,
    hotspotId,
  };
  const existing = await prisma.campusSpot.findUnique({ where: { schoolId_slug: { schoolId, slug } } });
  if (!existing) {
    await prisma.campusSpot.create({ data: { ...data, slug, schoolId } });
  } else if (!existing.checkedAt) {
    // isActive isn't touched: if an admin hid a spot, it stays hidden.
    await prisma.campusSpot.update({ where: { id: existing.id }, data });
  }
}

async function seedSampleStudents() {
  const stanford = await prisma.school.findUniqueOrThrow({ where: { slug: "stanford" } });
  const now = new Date();

  for (const s of SAMPLE_STUDENTS) {
    const email = `${s.first.toLowerCase()}.sample@${SAMPLE_EMAIL_DOMAIN}`;
    await prisma.user.upsert({
      where: { email },
      update: { payApps: [...s.payApps] },
      create: {
        email,
        payApps: [...s.payApps],
        emailVerified: now,
        schoolId: stanford.id,
        firstName: s.first,
        classYear: s.year,
        bio: s.bio,
        image: avatarDataUrl(s.first[0], s.color),
        ageVerifiedAt: now,
        termsAcceptedAt: now,
        profileCompletedAt: now,
      },
    });
  }
  console.log(`✓ ${SAMPLE_STUDENTS.length} sample students`);
}

// Sample trips, with days relative to "today" so the board always has upcoming rides.
// Maya and Jordan overlap on purpose (same airport, same morning) to demo matching.
type SampleTrip = {
  who: string;
  direction: TripDirection;
  hotspot: string; // hotspot slug
  inDays: number;
  earliest: string;
  latest: string;
  partySize?: number;
  largeBags?: number;
  smallBags?: number;
  flight?: { number: string; time: string };
  notes?: string;
  terminal?: string; // airports only
  campusSpot?: string; // campus spot slug (private: pool only)
};

const SAMPLE_TRIPS: SampleTrip[] = [
  { who: "Maya", direction: "FROM_CAMPUS", hotspot: "sfo", inDays: 1, earliest: "06:00", latest: "07:30", largeBags: 1, smallBags: 1, flight: { number: "UA 1520", time: "10:05" }, terminal: "Terminal 3", campusSpot: "cro-mem-turnaround" },
  { who: "Jordan", direction: "FROM_CAMPUS", hotspot: "sfo", inDays: 1, earliest: "06:30", latest: "08:00", largeBags: 1, flight: { number: "AS 331", time: "10:40" }, notes: "Flexible by 30 min", terminal: "Terminal 2", campusSpot: "faculty-club" },
  { who: "Jordan", direction: "FROM_CAMPUS", hotspot: "san-francisco", inDays: 2, earliest: "18:00", latest: "19:00", partySize: 2, notes: "Concert at Chase Center" },
  { who: "Diego", direction: "FROM_CAMPUS", hotspot: "sjc", inDays: 3, earliest: "13:00", latest: "15:00", largeBags: 2 },
  { who: "Priya", direction: "FROM_CAMPUS", hotspot: "santa-cruz", inDays: 4, earliest: "09:00", latest: "11:00", partySize: 2, smallBags: 2, notes: "Beach day, back around 6pm" },
  { who: "Sam", direction: "TO_CAMPUS", hotspot: "sfo", inDays: 5, earliest: "22:30", latest: "23:59", largeBags: 1, flight: { number: "DL 2218", time: "22:05" }, terminal: "International", campusSpot: "rays-grill" },
];

async function seedSampleTrips() {
  const stanford = await prisma.school.findUniqueOrThrow({ where: { slug: "stanford" } });
  const tz = stanford.timezone;
  const today = localDateString(new Date(), tz);

  // Start fresh each time so dates stay relative to today.
  // First remove pools that sample students are in. Real students' trips in
  // those pools go back to OPEN so they show up on the board again.
  const sampleWhere = { email: { endsWith: `@${SAMPLE_EMAIL_DOMAIN}` } };
  const samplePools = await prisma.pool.findMany({ where: { members: { some: { user: sampleWhere } } }, select: { id: true } });
  const poolIds = samplePools.map((p) => p.id);
  await prisma.trip.updateMany({
    where: { status: "POOLED", memberships: { some: { poolId: { in: poolIds } } }, user: { NOT: sampleWhere } },
    data: { status: "OPEN" },
  });
  await prisma.pool.deleteMany({ where: { id: { in: poolIds } } });
  await prisma.trip.deleteMany({ where: { user: { email: { endsWith: `@${SAMPLE_EMAIL_DOMAIN}` } } } });
  await prisma.waitlistRequest.deleteMany({ where: { user: sampleWhere } });
  // Destination clusters left with no trips (and never promoted) go too.
  await prisma.destinationCluster.deleteMany({ where: { schoolId: stanford.id, trips: { none: {} }, promotedHotspotId: null } });

  for (const t of SAMPLE_TRIPS) {
    const user = await prisma.user.findUniqueOrThrow({ where: { email: `${t.who.toLowerCase()}.sample@${SAMPLE_EMAIL_DOMAIN}` } });
    const hotspot = await prisma.hotspot.findUniqueOrThrow({ where: { schoolId_slug: { schoolId: stanford.id, slug: t.hotspot } } });
    const date = addDays(today, t.inDays);
    const spot = t.campusSpot
      ? await prisma.campusSpot.findUniqueOrThrow({ where: { schoolId_slug: { schoolId: stanford.id, slug: t.campusSpot } } })
      : null;
    await prisma.trip.create({
      data: {
        userId: user.id,
        schoolId: stanford.id,
        direction: t.direction,
        hotspotId: hotspot.id,
        placeName: hotspot.name,
        placeLat: hotspot.lat,
        placeLng: hotspot.lng,
        earliestDeparture: zonedToUtc(date, t.earliest, tz),
        latestDeparture: zonedToUtc(date, t.latest, tz),
        partySize: t.partySize ?? 1,
        largeBags: t.largeBags ?? 0,
        smallBags: t.smallBags ?? 0,
        notes: t.notes,
        flightNumber: t.flight?.number,
        flightTime: t.flight ? zonedToUtc(date, t.flight.time, tz) : undefined,
        airportTerminal: t.terminal,
        campusSpotId: spot?.id,
        canUberSplit: user.payApps.includes("UBER"),
      },
    });
  }
  console.log(`✓ ${SAMPLE_TRIPS.length} sample trips`);

  await seedSamplePool(stanford);
  await seedSampleHistory(stanford);
}

// ─── Past rides, so the admin dashboard (/admin/analytics) has something to show ───

// A tiny random-number generator with a fixed seed: the same "random" history every time.
function makeRandom(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

// Where past trips went, with typical departure hours. Repeats = more popular.
const HISTORY_ROUTES = [
  { hotspot: "sfo", hours: [5, 6, 7, 8, 14], fare: [5500, 7500] },
  { hotspot: "sfo", hours: [6, 7, 16, 21], fare: [5500, 7500] },
  { hotspot: "sfo", hours: [5, 9, 12], fare: [5500, 7500] },
  { hotspot: "sjc", hours: [6, 10, 15], fare: [3000, 4200] },
  { hotspot: "san-francisco", hours: [17, 18, 19, 20], fare: [6000, 8500] },
  { hotspot: "santa-cruz", hours: [9, 10], fare: [7000, 9500] },
];
// A typed-in place 4 sample students went to: one more student makes it a suggested hotspot.
const HALF_MOON_BAY = [
  { who: "Maya", name: "Half Moon Bay", lat: 37.4636, lng: -122.4286 },
  { who: "Jordan", name: "Half Moon Bay", lat: 37.4651, lng: -122.4302 },
  { who: "Priya", name: "Half Moon Bay State Beach", lat: 37.4622, lng: -122.4291 },
  { who: "Sam", name: "Half Moon Bay", lat: 37.4644, lng: -122.4270 },
];

async function seedSampleHistory(school: { id: string; timezone: string; campusLat: number; campusLng: number }) {
  const tz = school.timezone;
  const today = localDateString(new Date(), tz);
  const random = makeRandom(42);
  const pick = <T,>(list: T[]) => list[Math.floor(random() * list.length)];
  const students = await prisma.user.findMany({ where: { email: { endsWith: `@${SAMPLE_EMAIL_DOMAIN}` } } });
  const byName = (name: string) => students.find((s) => s.firstName === name)!;
  const hotspots = await prisma.hotspot.findMany({ where: { schoolId: school.id } });
  let trips = 0;
  let pools = 0;

  for (let daysAgo = 34; daysAgo >= 2; daysAgo -= 2) {
    const date = addDays(today, -daysAgo);
    const route = pick(HISTORY_ROUTES);
    const hotspot = hotspots.find((h) => h.slug === route.hotspot)!;
    const hour = pick(route.hours);
    const start = zonedToUtc(date, `${String(hour).padStart(2, "0")}:00`, tz);
    const end = new Date(start.getTime() + 90 * 60_000);
    const createdAt = new Date(start.getTime() - (1 + Math.floor(random() * 5)) * 86_400_000);
    // About 2 out of 3 times, two or three students shared the ride.
    const riders = [...students].sort(() => random() - 0.5).slice(0, random() < 0.67 ? 2 + Math.floor(random() * 2) : 1);
    const pooled = riders.length >= 2;

    const created = [];
    for (const rider of riders) {
      created.push(
        await prisma.trip.create({
          data: {
            userId: rider.id, schoolId: school.id, direction: "FROM_CAMPUS",
            hotspotId: hotspot.id, placeName: hotspot.name, placeLat: hotspot.lat, placeLng: hotspot.lng,
            earliestDeparture: start, latestDeparture: end, createdAt,
            status: pooled ? "COMPLETED" : "EXPIRED", canUberSplit: rider.payApps.includes("UBER"),
          },
        }),
      );
      trips++;
    }
    if (pooled) {
      const fare = route.fare[0] + Math.round((random() * (route.fare[1] - route.fare[0])) / 100) * 100;
      await prisma.pool.create({
        data: {
          schoolId: school.id, creatorId: riders[0].id, bookerId: riders[0].id, direction: "FROM_CAMPUS",
          hotspotId: hotspot.id, placeName: hotspot.name, placeLat: hotspot.lat, placeLng: hotspot.lng,
          windowStart: start, windowEnd: end, status: "COMPLETED", actualFareCents: fare,
          bookedAt: start, completedAt: new Date(end.getTime() + 3 * 3600_000), createdAt,
          members: { create: created.map((t) => ({ userId: t.userId, tripId: t.id, status: "APPROVED" as const })) },
        },
      });
      pools++;
    }
  }

  // Half Moon Bay: typed-in trips grouped into one destination cluster.
  let cluster: { lat: number; lng: number; count: number } | null = null;
  const hmbTrips = [];
  for (const [i, place] of HALF_MOON_BAY.entries()) {
    const date = addDays(today, -(4 + i * 6));
    const start = zonedToUtc(date, "10:00", tz);
    hmbTrips.push(
      await prisma.trip.create({
        data: {
          userId: byName(place.who).id, schoolId: school.id, direction: "FROM_CAMPUS",
          placeName: place.name, placeLat: place.lat, placeLng: place.lng,
          earliestDeparture: start, latestDeparture: new Date(start.getTime() + 2 * 3600_000),
          createdAt: new Date(start.getTime() - 2 * 86_400_000), status: "EXPIRED",
        },
      }),
    );
    trips++;
    cluster = cluster ? addToCluster(cluster, place) : { lat: place.lat, lng: place.lng, count: 1 };
  }
  const existingHmb = await prisma.hotspot.findFirst({ where: { schoolId: school.id, slug: "half-moon-bay" } });
  if (cluster && !existingHmb) {
    await prisma.destinationCluster.create({
      data: {
        schoolId: school.id, label: pickLabel(HALF_MOON_BAY.map((p) => p.name)), lat: cluster.lat, lng: cluster.lng,
        requestCount: cluster.count, trips: { connect: hmbTrips.map((t) => ({ id: t.id })) },
      },
    });
  }

  // Two ride alerts from the past: one got a matching trip, one didn't.
  for (const [who, slug, notified] of [["Diego", "sjc", true], ["Priya", "santa-cruz", false]] as const) {
    const h = hotspots.find((x) => x.slug === slug)!;
    await prisma.waitlistRequest.create({
      data: {
        userId: byName(who).id, schoolId: school.id, direction: "FROM_CAMPUS", hotspotId: h.id,
        placeName: h.name, placeLat: h.lat, placeLng: h.lng, date: zonedToUtc(addDays(today, -10), "00:00", tz),
        isActive: false, notifiedAt: notified ? new Date() : null, createdAt: new Date(Date.now() - 12 * 86_400_000),
      },
    });
  }
  console.log(`✓ Sample history: ${trips} past trips, ${pools} completed pools (for /admin/analytics)`);
}

// A ready-made pool: Maya (organizer) and Jordan, both to SFO tomorrow morning.
// It shows up under "Open pools" on the board, with seats left for you to join.
async function seedSamplePool(school: { id: string; campusLat: number; campusLng: number }) {
  const trips = await prisma.trip.findMany({
    where: {
      schoolId: school.id,
      hotspot: { slug: "sfo" },
      direction: "FROM_CAMPUS",
      user: { email: { in: [`maya.sample@${SAMPLE_EMAIL_DOMAIN}`, `jordan.sample@${SAMPLE_EMAIL_DOMAIN}`] } },
    },
    include: { user: { select: { firstName: true } } },
  });
  const maya = trips.find((t) => t.user.firstName === "Maya");
  const jordan = trips.find((t) => t.user.firstName === "Jordan");
  if (!maya || !jordan) return;

  const window = intersectWindows([windowOf(maya), windowOf(jordan)]);
  if (!window) return;
  const km = haversineKm({ lat: school.campusLat, lng: school.campusLng }, { lat: maya.placeLat, lng: maya.placeLng });
  const fare = estimateFare([], km);

  await prisma.pool.create({
    data: {
      schoolId: school.id,
      creatorId: maya.userId,
      bookerId: maya.userId,
      direction: maya.direction,
      hotspotId: maya.hotspotId,
      placeName: maya.placeName,
      placeLat: maya.placeLat,
      placeLng: maya.placeLng,
      windowStart: window.start,
      windowEnd: window.end,
      estFareLowCents: fare.lowCents,
      estFareHighCents: fare.highCents,
      members: {
        create: [
          { userId: maya.userId, tripId: maya.id, status: "APPROVED" },
          { userId: jordan.userId, tripId: jordan.id, status: "APPROVED" },
        ],
      },
    },
  });
  await prisma.trip.updateMany({ where: { id: { in: [maya.id, jordan.id] } }, data: { status: "POOLED" } });
  console.log("✓ 1 sample pool (Maya + Jordan → SFO tomorrow)");
}

async function main() {
  await seedSchools();

  // Never put fake users in the production database.
  const isProduction = process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production";
  if (!isProduction) {
    await seedSampleStudents();
    await seedSampleTrips();
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
