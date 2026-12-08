// Seed script: fills the database with schools, hotspots, and (in development)
// some fake sample students so the app doesn't look empty.
//
// Run with:  npm run db:seed
// It's safe to run more than once: it updates existing rows instead of duplicating.

import { PrismaClient, type TripDirection } from "@prisma/client";
import { SCHOOLS } from "./schools";
import { addDays, localDateString, zonedToUtc } from "../src/lib/time";

const prisma = new PrismaClient();

const SAMPLE_EMAIL_DOMAIN = "sample.offcampus.invalid";

// Sample students use an `.invalid` email domain, which can never receive
// mail, so nobody can ever sign in as them.
const SAMPLE_STUDENTS = [
  { first: "Maya", year: "2027", bio: "CS + piano. Usually flying out of SFO.", color: "#6366f1" },
  { first: "Jordan", year: "2028", bio: "Econ. Weekend trips to the city.", color: "#0ea5e9" },
  { first: "Priya", year: "2026", bio: "Bioengineering. Santa Cruz beach person.", color: "#10b981" },
  { first: "Diego", year: "2029", bio: "Frosh in Wilbur. Going home to LA a lot.", color: "#f59e0b" },
  { first: "Sam", year: "Grad", bio: "PhD student in MS&E.", color: "#ef4444" },
];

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
    const { hotspots, ...schoolFields } = cfg;

    const school = await prisma.school.upsert({
      where: { slug: cfg.slug },
      update: schoolFields,
      create: schoolFields,
    });

    for (const h of hotspots) {
      const data = {
        name: h.name,
        category: h.category,
        lat: h.lat,
        lng: h.lng,
        servedByShuttle: h.servedByShuttle ?? false,
        sortOrder: h.sortOrder ?? 100,
      };
      await prisma.hotspot.upsert({
        where: { schoolId_slug: { schoolId: school.id, slug: h.slug } },
        // Don't overwrite edits an admin made in the app; only fill in new hotspots.
        update: {},
        create: { ...data, slug: h.slug, schoolId: school.id, source: "SEEDED" },
      });
    }

    console.log(`✓ ${school.name}: ${hotspots.length} hotspots`);
  }
}

async function seedSampleStudents() {
  const stanford = await prisma.school.findUniqueOrThrow({ where: { slug: "stanford" } });
  const now = new Date();

  for (const s of SAMPLE_STUDENTS) {
    const email = `${s.first.toLowerCase()}.sample@${SAMPLE_EMAIL_DOMAIN}`;
    await prisma.user.upsert({
      where: { email },
      update: {},
      create: {
        email,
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
};

const SAMPLE_TRIPS: SampleTrip[] = [
  { who: "Maya", direction: "FROM_CAMPUS", hotspot: "sfo", inDays: 1, earliest: "06:00", latest: "07:30", largeBags: 1, smallBags: 1, flight: { number: "UA 1520", time: "10:05" } },
  { who: "Jordan", direction: "FROM_CAMPUS", hotspot: "sfo", inDays: 1, earliest: "06:30", latest: "08:00", largeBags: 1, flight: { number: "AS 331", time: "10:40" }, notes: "Flexible by 30 min" },
  { who: "Jordan", direction: "FROM_CAMPUS", hotspot: "san-francisco", inDays: 2, earliest: "18:00", latest: "19:00", partySize: 2, notes: "Concert at Chase Center" },
  { who: "Diego", direction: "FROM_CAMPUS", hotspot: "sjc", inDays: 3, earliest: "13:00", latest: "15:00", largeBags: 2 },
  { who: "Priya", direction: "FROM_CAMPUS", hotspot: "santa-cruz", inDays: 4, earliest: "09:00", latest: "11:00", partySize: 2, smallBags: 2, notes: "Beach day, back around 6pm" },
  { who: "Sam", direction: "TO_CAMPUS", hotspot: "sfo", inDays: 5, earliest: "22:30", latest: "23:59", largeBags: 1, flight: { number: "DL 2218", time: "22:05" } },
];

async function seedSampleTrips() {
  const stanford = await prisma.school.findUniqueOrThrow({ where: { slug: "stanford" } });
  const tz = stanford.timezone;
  const today = localDateString(new Date(), tz);

  // Start fresh each time so dates stay relative to today.
  await prisma.trip.deleteMany({ where: { user: { email: { endsWith: `@${SAMPLE_EMAIL_DOMAIN}` } } } });

  for (const t of SAMPLE_TRIPS) {
    const user = await prisma.user.findUniqueOrThrow({ where: { email: `${t.who.toLowerCase()}.sample@${SAMPLE_EMAIL_DOMAIN}` } });
    const hotspot = await prisma.hotspot.findUniqueOrThrow({ where: { schoolId_slug: { schoolId: stanford.id, slug: t.hotspot } } });
    const date = addDays(today, t.inDays);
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
      },
    });
  }
  console.log(`✓ ${SAMPLE_TRIPS.length} sample trips`);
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
