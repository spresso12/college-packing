-- Airports don't show a street address (each terminal has its own meeting spot instead).
UPDATE "Hotspot" SET "address" = NULL WHERE "slug" IN ('sfo', 'sjc');
