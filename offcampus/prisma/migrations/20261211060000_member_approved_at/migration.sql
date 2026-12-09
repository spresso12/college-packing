-- When a rider was accepted into a pool. Their chat starts here: someone who
-- joins later doesn't see what the group said before they were in.
ALTER TABLE "PoolMember" ADD COLUMN "approvedAt" TIMESTAMP(3);
