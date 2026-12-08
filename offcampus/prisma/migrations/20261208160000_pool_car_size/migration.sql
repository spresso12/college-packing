-- CreateEnum
CREATE TYPE "CarSize" AS ENUM ('STANDARD', 'XL');

-- AlterTable
ALTER TABLE "Pool" ADD COLUMN     "carSize" "CarSize" NOT NULL DEFAULT 'STANDARD';

