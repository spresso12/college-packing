// Math for the admin dashboard (/admin/analytics). No database here, so it's
// easy to test: see analytics.test.ts.
import { addDays, localDateString, localHour } from "./time";

/** "42%" style match rate, or null when there's nothing to measure yet. */
export function matchRate(matched: number, total: number): number | null {
  if (total <= 0) return null;
  return Math.round((matched / total) * 100);
}

/**
 * How much riders saved by sharing, compared with each booking the same ride
 * alone. With a $60 fare and 3 seats, each rider pays $20 instead of $60, so
 * each saves $40.
 * `seats` is everyone in the car (a student riding with a friend counts 2).
 */
export function averageSavings(pools: { fareCents: number | null; seats: number }[]) {
  let totalCents = 0;
  let riders = 0;
  for (const p of pools) {
    if (p.fareCents === null || p.fareCents <= 0 || p.seats < 2) continue;
    totalCents += p.fareCents * (p.seats - 1); // each of `seats` riders saves fare − fare/seats
    riders += p.seats;
  }
  return { riders, totalCents, perRiderCents: riders ? Math.round(totalCents / riders) : null };
}

/** The fare to use for a finished pool: the real one, or the middle of the estimate. */
export function poolFareCents(pool: { actualFareCents: number | null; estFareLowCents: number | null; estFareHighCents: number | null }) {
  if (pool.actualFareCents) return pool.actualFareCents;
  if (pool.estFareLowCents && pool.estFareHighCents) return Math.round((pool.estFareLowCents + pool.estFareHighCents) / 2);
  return null;
}

/** How many trips leave in each hour of the day (0 = midnight–1am), in the school's timezone. */
export function hourHistogram(dates: Date[], timeZone: string): number[] {
  const hours = Array.from({ length: 24 }, () => 0);
  for (const d of dates) hours[localHour(d, timeZone)]++;
  return hours;
}

/** The Monday that starts the week containing `date`, as "YYYY-MM-DD" (school timezone). */
export function weekStart(date: Date, timeZone: string): string {
  const day = localDateString(date, timeZone);
  // Day of week for a plain calendar date (0 = Sunday). Noon UTC avoids timezone edge cases.
  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
  return addDays(day, -((weekday + 6) % 7));
}

/** The last `count` week starts, oldest first, ending with the week of `now`. */
export function recentWeeks(now: Date, timeZone: string, count: number): string[] {
  const current = weekStart(now, timeZone);
  return Array.from({ length: count }, (_, i) => addDays(current, -7 * (count - 1 - i)));
}

/**
 * Top destinations by week: one row per destination with a count per week.
 * Rows are sorted by total (most popular first); only the top `limit` are kept.
 */
export function topDestinationsByWeek(
  trips: { destination: string; createdAt: Date }[],
  weeks: string[],
  timeZone: string,
  limit = 10,
): { destination: string; counts: number[]; total: number }[] {
  const index = new Map(weeks.map((w, i) => [w, i]));
  const rows = new Map<string, number[]>();
  for (const t of trips) {
    const i = index.get(weekStart(t.createdAt, timeZone));
    if (i === undefined) continue; // outside the weeks shown
    const counts = rows.get(t.destination) ?? weeks.map(() => 0);
    counts[i]++;
    rows.set(t.destination, counts);
  }
  return [...rows.entries()]
    .map(([destination, counts]) => ({ destination, counts, total: counts.reduce((a, b) => a + b, 0) }))
    .sort((a, b) => b.total - a.total || a.destination.localeCompare(b.destination))
    .slice(0, limit);
}
