// Seed script: fills the database with schools, hotspots, and (in development)
// some fake sample students so the app doesn't look empty.
//
// Run with:  npm run db:seed
// It's safe to run more than once: it updates existing rows instead of duplicating.

import { PrismaClient } from "@prisma/client";
import { SCHOOLS } from "./schools";

const prisma = new PrismaClient();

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
    const email = `${s.first.toLowerCase()}.sample@sample.offcampus.invalid`;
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

async function main() {
  await seedSchools();

  // Never put fake users in the production database.
  const isProduction = process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production";
  if (!isProduction) {
    await seedSampleStudents();
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
