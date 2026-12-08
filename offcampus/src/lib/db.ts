// One shared database client for the whole app.
//
// In development, Next.js reloads code on every save. Without this trick each
// reload would open a new database connection until Postgres runs out.
import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
