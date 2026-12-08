-- AlterTable
ALTER TABLE "Trip" ADD COLUMN     "payApps" "PayApp"[] DEFAULT ARRAY[]::"PayApp"[];


-- Existing trips: copy each rider's payment apps from their profile.
UPDATE "Trip" t SET "payApps" = u."payApps" FROM "User" u WHERE t."userId" = u."id";
