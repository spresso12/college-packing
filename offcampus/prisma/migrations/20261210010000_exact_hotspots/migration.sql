-- Exact spots only (Stanford): every destination is one place, never a whole
-- city, so two students who match are really going to the same door.
-- Data-only migration: the seed never overwrites hotspots that already exist,
-- so databases created before this change are updated here.

-- Whole cities: hidden from the list. Rows stay so old trips keep their name.
UPDATE "Hotspot" SET "isActive" = false, "updatedAt" = NOW()
WHERE "slug" IN ('san-francisco', 'santa-cruz')
  AND "schoolId" IN (SELECT "id" FROM "School" WHERE "slug" = 'stanford');

-- Broad areas narrowed to one spot each.
UPDATE "Hotspot" SET "name" = 'Stanford Theatre (downtown Palo Alto)', "lat" = 37.448, "lng" = -122.1598, "updatedAt" = NOW()
WHERE "slug" = 'downtown-palo-alto' AND "schoolId" IN (SELECT "id" FROM "School" WHERE "slug" = 'stanford');

UPDATE "Hotspot" SET "name" = 'California Ave Caltrain station', "category" = 'TRANSIT', "lat" = 37.4293, "lng" = -122.1421, "updatedAt" = NOW()
WHERE "slug" = 'california-ave' AND "schoolId" IN (SELECT "id" FROM "School" WHERE "slug" = 'stanford');

UPDATE "Hotspot" SET "name" = 'Trader Joe''s (Town & Country Village)', "updatedAt" = NOW()
WHERE "slug" = 'town-and-country' AND "schoolId" IN (SELECT "id" FROM "School" WHERE "slug" = 'stanford');

UPDATE "Hotspot" SET "name" = 'Target (San Antonio Center, Mountain View)', "updatedAt" = NOW()
WHERE "slug" = 'san-antonio-target' AND "schoolId" IN (SELECT "id" FROM "School" WHERE "slug" = 'stanford');

-- New: Costco.
INSERT INTO "Hotspot" ("id", "schoolId", "slug", "name", "category", "lat", "lng", "servedByShuttle", "terminals", "sortOrder", "isActive", "source", "createdAt", "updatedAt")
SELECT 'hs_' || md5(random()::text || clock_timestamp()::text), "id", 'costco-mountain-view', 'Costco (Mountain View)', 'SHOPPING', 37.4206, -122.0959, false, ARRAY[]::TEXT[], 26, true, 'SEEDED', NOW(), NOW()
FROM "School" WHERE "slug" = 'stanford'
ON CONFLICT ("schoolId", "slug") DO NOTHING;
