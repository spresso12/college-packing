-- AlterTable
ALTER TABLE "Pool" ADD COLUMN     "pickupTimeAuto" BOOLEAN NOT NULL DEFAULT true;


-- Pools that already have a time typed by the organizer keep it.
UPDATE "Pool" SET "pickupTimeAuto" = false WHERE "pickupTime" IS NOT NULL;

-- Live pools without a time get the app's pick: the start of the shared
-- window, rounded up to the next 15 minutes.
UPDATE "Pool"
SET "pickupTime" = to_timestamp(ceil(extract(epoch FROM "windowStart") / 900) * 900) AT TIME ZONE 'UTC'
WHERE "pickupTime" IS NULL AND "status" IN ('OPEN', 'FULL', 'BOOKED');
