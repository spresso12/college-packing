-- A meeting spot is only where riders MEET: no car has been called yet, so
-- its description never mentions a car. Matches prisma/schools.ts.
UPDATE "CampusSpot" SET "meetNote" = replace("meetNote", ' The car stops in the parking lot in front.', '')
WHERE "meetNote" LIKE '% The car stops in the parking lot in front.%';

UPDATE "CampusSpot" SET "meetNote" = 'On Lagunita Dr in front of the Faculty Club (439 Lagunita Dr). It''s the closest spot on a road to Tresidder, whose front faces White Plaza.'
WHERE "slug" = 'faculty-club' AND "checkedAt" IS NULL;

-- Caltrain: meet right at the station, where you get off the train.
UPDATE "CampusSpot" SET "name" = 'Palo Alto Caltrain station, Alma St side',
  "meetNote" = 'Right at the station, so you can meet as soon as you get off the train. Go to the Alma St side of the station (east side of the tracks) and wait in the pick-up/drop-off area. 95 University Ave, Palo Alto.'
WHERE "slug" = 'pa-alma-st' AND "checkedAt" IS NULL;
UPDATE "CampusSpot" SET "name" = 'California Ave Caltrain station entrance',
  "meetNote" = 'Right at the station, so you can meet as soon as you get off the train. Wait at the station entrance at the end of California Ave. 101 California Ave, Palo Alto.'
WHERE "slug" = 'cal-ave-station' AND "checkedAt" IS NULL;

-- Meeting notes already copied onto upcoming rides: same clean-up.
UPDATE "Pool" SET "pickupNote" = NULLIF(btrim(regexp_replace(replace("pickupNote", ' The car stops in the parking lot in front.', ''), '\s*Car stops on [^.]*\.', '', 'g')), '')
WHERE "status" IN ('OPEN', 'FULL', 'BOOKED') AND ("pickupNote" LIKE '%Car stops on%' OR "pickupNote" LIKE '%The car stops%');
