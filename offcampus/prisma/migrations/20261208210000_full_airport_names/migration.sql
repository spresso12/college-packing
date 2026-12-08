-- Full airport names instead of abbreviations ("SFO (San Francisco Airport)").
-- The places, and the copies saved on trips, pools and ride alerts.
UPDATE "Hotspot" SET "name" = 'San Francisco International Airport' WHERE "slug" = 'sfo';
UPDATE "Hotspot" SET "name" = 'San José Mineta International Airport' WHERE "slug" = 'sjc';

UPDATE "Trip" SET "placeName" = 'San Francisco International Airport' WHERE "placeName" = 'SFO (San Francisco Airport)';
UPDATE "Trip" SET "placeName" = 'San José Mineta International Airport' WHERE "placeName" = 'SJC (San José Airport)';
UPDATE "Pool" SET "placeName" = 'San Francisco International Airport' WHERE "placeName" = 'SFO (San Francisco Airport)';
UPDATE "Pool" SET "placeName" = 'San José Mineta International Airport' WHERE "placeName" = 'SJC (San José Airport)';
UPDATE "WaitlistRequest" SET "placeName" = 'San Francisco International Airport' WHERE "placeName" = 'SFO (San Francisco Airport)';
UPDATE "WaitlistRequest" SET "placeName" = 'San José Mineta International Airport' WHERE "placeName" = 'SJC (San José Airport)';
