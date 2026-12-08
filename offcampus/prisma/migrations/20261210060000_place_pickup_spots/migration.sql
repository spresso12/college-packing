-- Coming back to campus: ONE exact pickup spot (with its address) at every
-- popular place that isn't an airport. (Airports use the terminal instead.)
-- Matches prisma/schools.ts. Spots an admin already checked are left alone.

-- Downtown is now one exact spot (the Stanford Theatre), so its old
-- Caltrain / City Hall spots are retired, and the Alma St spot moves to
-- the Palo Alto Caltrain place, where it belongs.
UPDATE "CampusSpot" SET "isActive" = false
WHERE "slug" IN ('pa-transit-center', 'pa-city-hall') AND "checkedAt" IS NULL;

INSERT INTO "CampusSpot" ("id", "schoolId", "hotspotId", "slug", "name", "meetNote", "street", "lat", "lng", "sortOrder", "isActive")
SELECT gen_random_uuid()::text, h."schoolId", h."id", v.slug, v.name, v.note, v.street, v.lat, v.lng, 1, true
FROM (VALUES
  ('palo-alto-caltrain', 'pa-alma-st', 'Palo Alto Caltrain, Alma St pick-up area',
   'In the pick-up/drop-off area on Alma St, on the east side of the Palo Alto Caltrain station, 95 University Ave, Palo Alto.', 'Alma St', 37.4431, -122.1641),
  ('downtown-palo-alto', 'stanford-theatre-front', 'In front of the Stanford Theatre',
   'On the sidewalk in front of the Stanford Theatre, under the sign, 221 University Ave, Palo Alto.', 'University Ave', 37.4482, -122.1598),
  ('stanford-shopping-center', 'ssc-nordstrom', 'Stanford Shopping Center rideshare zone, by Nordstrom',
   'At the mall''s rideshare pick-up zone in front of Nordstrom, 550 Stanford Shopping Center, Palo Alto.', NULL, 37.4433, -122.1728),
  ('california-ave', 'cal-ave-station', 'California Ave Caltrain, station entrance',
   'At the end of California Ave by the Caltrain station entrance, 101 California Ave, Palo Alto.', 'California Ave', 37.4293, -122.1421),
  ('town-and-country', 'tj-front-door', 'Trader Joe''s front door',
   'At the front door of Trader Joe''s, 855 El Camino Real, Palo Alto (Town & Country Village). The car stops in the parking lot in front.', NULL, 37.4383, -122.159),
  ('san-antonio-target', 'target-front-door', 'Target front door',
   'At the front door of Target, 555 Showers Dr, Mountain View. The car stops in the parking lot in front.', NULL, 37.4032, -122.108),
  ('costco-mountain-view', 'costco-front-door', 'Costco front door',
   'At the front door of Costco, 1000 N Rengstorff Ave, Mountain View. The car stops in the parking lot in front.', NULL, 37.4206, -122.0959)
) AS v(hotspot, slug, name, note, street, lat, lng)
JOIN "Hotspot" h ON h."slug" = v.hotspot
ON CONFLICT ("schoolId", "slug") DO UPDATE SET
  "hotspotId" = EXCLUDED."hotspotId", "name" = EXCLUDED."name", "meetNote" = EXCLUDED."meetNote",
  "street" = EXCLUDED."street", "lat" = EXCLUDED."lat", "lng" = EXCLUDED."lng",
  "sortOrder" = EXCLUDED."sortOrder", "isActive" = true
WHERE "CampusSpot"."checkedAt" IS NULL;
