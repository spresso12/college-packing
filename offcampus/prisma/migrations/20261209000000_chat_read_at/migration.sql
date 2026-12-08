-- When each rider last had their pool chat open (unread counts in Messages).
ALTER TABLE "PoolMember" ADD COLUMN "chatReadAt" TIMESTAMP(3);
