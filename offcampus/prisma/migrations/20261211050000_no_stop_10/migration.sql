-- SJC Terminal B directions: drop the "(Lyft picks up at Stop 10...)" aside,
-- from rides that already saved it and from the "set the meeting spot" chat note.
UPDATE "Pool" SET "pickupNote" = REPLACE("pickupNote", ' (Lyft picks up at Stop 10, a few steps along)', '')
  WHERE "pickupNote" LIKE '%Stop 10%';
UPDATE "Message" SET "body" = REPLACE("body", ' (Lyft picks up at Stop 10, a few steps along)', '')
  WHERE "kind" = 'SYSTEM' AND "body" LIKE '%Stop 10%';
