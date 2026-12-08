-- CreateTable
CREATE TABLE "LiveLook" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LiveLook_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LiveLook_userId_key" ON "LiveLook"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "LiveLook_tripId_key" ON "LiveLook"("tripId");

-- CreateIndex
CREATE INDEX "LiveLook_schoolId_expiresAt_idx" ON "LiveLook"("schoolId", "expiresAt");

-- AddForeignKey
ALTER TABLE "LiveLook" ADD CONSTRAINT "LiveLook_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LiveLook" ADD CONSTRAINT "LiveLook_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

