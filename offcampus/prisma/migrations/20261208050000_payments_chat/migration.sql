-- CreateEnum
CREATE TYPE "SplitMethod" AS ENUM ('UBER_SPLIT_FARE', 'PAY_BOOKER');

-- CreateEnum
CREATE TYPE "MessageKind" AS ENUM ('USER', 'SYSTEM');

-- AlterEnum
ALTER TYPE "ReliabilityEventType" ADD VALUE 'UNPAID_SHARE';

-- AlterTable
ALTER TABLE "Message" ADD COLUMN     "kind" "MessageKind" NOT NULL DEFAULT 'USER';

-- AlterTable
ALTER TABLE "Pool" ADD COLUMN     "actualFareCents" INTEGER,
ADD COLUMN     "payCashtag" TEXT,
ADD COLUMN     "payVenmo" TEXT,
ADD COLUMN     "payZelle" TEXT,
ADD COLUMN     "splitMethod" "SplitMethod" NOT NULL DEFAULT 'UBER_SPLIT_FARE';

-- AlterTable
ALTER TABLE "PoolMember" ADD COLUMN     "paidAt" TIMESTAMP(3),
ADD COLUMN     "paymentConfirmedAt" TIMESTAMP(3),
ADD COLUMN     "paymentFlaggedAt" TIMESTAMP(3);

