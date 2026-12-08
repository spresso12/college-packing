-- AlterTable
ALTER TABLE "Invite" ADD COLUMN     "isActive" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "Notification" DROP COLUMN "channel",
DROP COLUMN "payload",
DROP COLUMN "sentAt",
ADD COLUMN     "body" TEXT NOT NULL,
ADD COLUMN     "emailedAt" TIMESTAMP(3),
ADD COLUMN     "pushedAt" TIMESTAMP(3),
ADD COLUMN     "title" TEXT NOT NULL,
ADD COLUMN     "url" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "emailNotifications" BOOLEAN NOT NULL DEFAULT true;

-- DropEnum
DROP TYPE "NotificationChannel";

-- CreateIndex
CREATE INDEX "Notification_userId_createdAt_idx" ON "Notification"("userId", "createdAt");

