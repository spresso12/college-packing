-- "Lyft app" is no longer a payment choice on the profile: Lyft can't split a
-- fare or send money, so it never changed how anyone pays. Clear it from saved
-- profiles. (The enum value stays so old data and code keep working.)
UPDATE "User" SET "payApps" = array_remove("payApps", 'LYFT'::"PayApp") WHERE 'LYFT'::"PayApp" = ANY("payApps");
