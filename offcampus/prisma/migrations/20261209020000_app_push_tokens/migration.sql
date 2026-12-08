-- iPhone app push addresses (one per phone), for ride notifications through Apple.
-- CreateTable
CREATE TABLE "AppPushToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "sandbox" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppPushToken_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AppPushToken_token_key" ON "AppPushToken"("token");

-- CreateIndex
CREATE INDEX "AppPushToken_userId_idx" ON "AppPushToken"("userId");

-- AddForeignKey
ALTER TABLE "AppPushToken" ADD CONSTRAINT "AppPushToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

