-- CreateEnum
CREATE TYPE "PayApp" AS ENUM ('UBER', 'LYFT', 'VENMO', 'CASH_APP', 'ZELLE');

-- AlterTable
ALTER TABLE "CampusSpot" ADD COLUMN     "checkedAt" TIMESTAMP(3),
ADD COLUMN     "meetNote" TEXT,
ADD COLUMN     "street" TEXT;

-- AlterTable
ALTER TABLE "Pool" ADD COLUMN     "appSplitOnly" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "PoolMember" ADD COLUMN     "atMeetingSpotAt" TIMESTAMP(3),
ADD COLUMN     "findMeNote" TEXT;

-- AlterTable
ALTER TABLE "Trip" ADD COLUMN     "appSplitOnly" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "canUberSplit" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "payApps" "PayApp"[] DEFAULT ARRAY[]::"PayApp"[];

