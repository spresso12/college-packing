-- AlterTable
ALTER TABLE "Trip" ADD COLUMN     "riderGender" "Gender";


-- Fill it in for trips that already exist.
UPDATE "Trip" t SET "riderGender" = u."gender" FROM "User" u WHERE u."id" = t."userId";
