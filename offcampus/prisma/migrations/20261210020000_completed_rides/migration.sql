-- How many rides each student has finished. Students with none (and no
-- reports against them) show as "Reliability: New rider" instead of a score.
ALTER TABLE "User" ADD COLUMN "completedRides" INTEGER NOT NULL DEFAULT 0;

-- Fill it in from the rides already finished.
UPDATE "User" u SET "completedRides" = c.n
FROM (SELECT "userId", COUNT(*)::int AS n FROM "ReliabilityEvent" WHERE "type" = 'COMPLETED_RIDE' GROUP BY "userId") c
WHERE c."userId" = u."id";

-- Late cancels no longer lower the score (only riders who rode with you can):
-- give back points taken for them before this change.
UPDATE "User" u SET "reliabilityScore" = LEAST(100, u."reliabilityScore" - c.total)
FROM (SELECT "userId", SUM("delta")::int AS total FROM "ReliabilityEvent" WHERE "type" = 'LATE_CANCEL' GROUP BY "userId") c
WHERE c."userId" = u."id" AND c.total < 0;
UPDATE "ReliabilityEvent" SET "delta" = 0 WHERE "type" = 'LATE_CANCEL';
