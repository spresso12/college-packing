-- Every popular place gets its exact street address, shown under its name.
ALTER TABLE "Hotspot" ADD COLUMN "address" TEXT;

UPDATE "Hotspot" SET "address" = '780 S Airport Blvd, San Francisco, CA 94128' WHERE "slug" = 'sfo';
UPDATE "Hotspot" SET "address" = '1701 Airport Blvd, San Jose, CA 95110' WHERE "slug" = 'sjc';
UPDATE "Hotspot" SET "address" = '95 University Ave, Palo Alto, CA 94301' WHERE "slug" = 'palo-alto-caltrain';
UPDATE "Hotspot" SET "address" = '221 University Ave, Palo Alto, CA 94301' WHERE "slug" = 'downtown-palo-alto';
UPDATE "Hotspot" SET "address" = '180 El Camino Real, Palo Alto, CA 94304' WHERE "slug" = 'stanford-shopping-center';
UPDATE "Hotspot" SET "address" = '101 California Ave, Palo Alto, CA 94306' WHERE "slug" = 'california-ave';
UPDATE "Hotspot" SET "address" = '855 El Camino Real, Palo Alto, CA 94301' WHERE "slug" = 'town-and-country';
UPDATE "Hotspot" SET "address" = '555 Showers Dr, Mountain View, CA 94040' WHERE "slug" = 'san-antonio-target';
UPDATE "Hotspot" SET "address" = '1000 N Rengstorff Ave, Mountain View, CA 94043' WHERE "slug" = 'costco-mountain-view';
