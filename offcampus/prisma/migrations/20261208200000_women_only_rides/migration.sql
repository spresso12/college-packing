-- "Same-gender" rides are now women-only (only women can ask for one).
-- Trips that asked for it but aren't from a woman stop being restricted.
UPDATE "Trip" SET "sameGenderOnly" = false
WHERE "sameGenderOnly" = true AND ("riderGender" IS NULL OR "riderGender" <> 'WOMAN');

-- A pool is women-only only if one of its riders' trips still asks for it.
UPDATE "Pool" p SET "sameGenderOnly" = false
WHERE p."sameGenderOnly" = true AND NOT EXISTS (
  SELECT 1 FROM "PoolMember" m JOIN "Trip" t ON t."id" = m."tripId"
  WHERE m."poolId" = p."id" AND m."status" = 'APPROVED' AND t."sameGenderOnly" = true
);
