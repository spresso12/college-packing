-- How far each student will go to meet someone on Near me (they pick it).
ALTER TABLE "LiveLook" ADD COLUMN "radiusKm" DOUBLE PRECISION NOT NULL DEFAULT 3.2;
