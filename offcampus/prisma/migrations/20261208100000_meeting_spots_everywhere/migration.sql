-- AlterTable
ALTER TABLE "CampusSpot" ADD COLUMN     "hotspotId" TEXT;

-- AlterTable
ALTER TABLE "Pool" ADD COLUMN     "carDescription" TEXT,
ADD COLUMN     "pickupAuto" BOOLEAN NOT NULL DEFAULT false;

-- AddForeignKey
ALTER TABLE "CampusSpot" ADD CONSTRAINT "CampusSpot_hotspotId_fkey" FOREIGN KEY ("hotspotId") REFERENCES "Hotspot"("id") ON DELETE CASCADE ON UPDATE CASCADE;

