-- Older automatic chat messages had a pin emoji ("📍 Meeting spot: ...").
-- OffCampus never shows emoji, so take it out of SYSTEM messages only
-- (what students typed themselves is left exactly as they wrote it).
UPDATE "Message"
SET "body" = btrim(replace("body", '📍', ''))
WHERE "kind" = 'SYSTEM' AND "body" LIKE '%📍%';
