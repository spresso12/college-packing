-- Swipe to delete a group chat from your Messages list (only yours).
ALTER TABLE "PoolMember" ADD COLUMN "chatHiddenAt" TIMESTAMP(3);
