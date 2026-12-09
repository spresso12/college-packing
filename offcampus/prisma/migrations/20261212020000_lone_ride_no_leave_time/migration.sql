-- A live ride with only one person in it (and nobody who ever left it) has no
-- leave time yet: it's open until the end of its window (see syncPool in
-- src/lib/pools.ts). Older rides got one automatically, at the owner's
-- earliest time, which closed join requests before the owner could answer.
UPDATE "Pool" p
SET "pickupTime" = NULL
WHERE p."status" IN ('OPEN', 'FULL')
  AND p."pickupTimeAuto" = true
  AND p."pickupTime" IS NOT NULL
  AND (SELECT count(*) FROM "PoolMember" m WHERE m."poolId" = p."id" AND m."status" = 'APPROVED') < 2
  AND NOT EXISTS (SELECT 1 FROM "PoolMember" m WHERE m."poolId" = p."id" AND m."status" = 'LEFT');
