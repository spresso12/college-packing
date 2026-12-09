// Simple rate limiting stored in the database, so it works the same on every
// server (Vercel runs many copies of the app).
//
//   if (await isRateLimited(`signin-email:${email}`, 5, HOUR)) return "Too many tries";
import { prisma } from "@/lib/db";

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/**
 * Records one attempt for `key` and returns true if there have now been more
 * than `limit` attempts in the last `windowMs`.
 *
 * The attempt is saved FIRST and then counted, so many requests sent at the
 * same moment can't all slip under the limit (each one sees the others).
 */
export async function isRateLimited(key: string, limit: number, windowMs: number): Promise<boolean> {
  const since = new Date(Date.now() - windowMs);
  // Tidy up this key's old rows so the table stays small.
  await prisma.rateLimitHit.deleteMany({ where: { key, createdAt: { lt: since } } });
  await prisma.rateLimitHit.create({ data: { key } });
  const recent = await prisma.rateLimitHit.count({ where: { key, createdAt: { gte: since } } });
  return recent > limit;
}
