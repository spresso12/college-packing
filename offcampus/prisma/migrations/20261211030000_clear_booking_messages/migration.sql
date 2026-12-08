-- OffCampus no longer books cars or handles paying (riders meet first, then
-- one of them calls an Uber or Lyft). Remove the old AUTOMATIC chat messages
-- about booking, fares and Split Fare. Riders' own messages are never touched.
-- (A report about one of these keeps existing, just without the message link.)
UPDATE "Report" SET "messageId" = NULL WHERE "messageId" IN (
  SELECT "id" FROM "Message" WHERE "kind" = 'SYSTEM' AND (
    "body" ~* '(booked the ride|cancelled the booking|updated the fare|split the fare|split fare|paid their share|hasn''t paid their share|pays? [A-Za-z]+ back|pay [A-Za-z]+ directly|switched (back )?to (an UberXL|a regular car)|^Your car:)'
  )
);
DELETE FROM "Message" WHERE "kind" = 'SYSTEM' AND (
  "body" ~* '(booked the ride|cancelled the booking|updated the fare|split the fare|split fare|paid their share|hasn''t paid their share|pays? [A-Za-z]+ back|pay [A-Za-z]+ directly|switched (back )?to (an UberXL|a regular car)|^Your car:)'
);
