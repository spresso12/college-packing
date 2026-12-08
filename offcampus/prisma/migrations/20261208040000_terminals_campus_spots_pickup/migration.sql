-- AlterTable
ALTER TABLE "Hotspot" ADD COLUMN     "terminals" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "Pool" ADD COLUMN     "pickupLat" DOUBLE PRECISION,
ADD COLUMN     "pickupLng" DOUBLE PRECISION,
ADD COLUMN     "pickupNote" TEXT;

-- AlterTable
ALTER TABLE "Trip" ADD COLUMN     "airportTerminal" TEXT,
ADD COLUMN     "campusSpotId" TEXT,
ADD COLUMN     "campusSpotNote" TEXT;

-- CreateTable
CREATE TABLE "CampusSpot" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 100,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "CampusSpot_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CampusSpot_schoolId_slug_key" ON "CampusSpot"("schoolId", "slug");

-- AddForeignKey
ALTER TABLE "CampusSpot" ADD CONSTRAINT "CampusSpot_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Trip" ADD CONSTRAINT "Trip_campusSpotId_fkey" FOREIGN KEY ("campusSpotId") REFERENCES "CampusSpot"("id") ON DELETE SET NULL ON UPDATE CASCADE;

