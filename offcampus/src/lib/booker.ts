// Picking who books the car. A pure function, so it's easy to test (booker.test.ts).
import { possibleBookers } from "./pay-paths";

/**
 * Who books the car, picked automatically (nobody has to decide):
 *   0. someone everyone else can pay (see lib/pay-paths.ts), if anyone is,
 *   1. someone with the Uber app, so Uber Split Fare works for everyone,
 *   2. then the most reliable rider,
 *   3. then the organizer, then whoever joined first.
 * The current booker keeps the job while they're in the pool, unless they
 * don't have Uber and someone else does. That way it doesn't flip-flop
 * every time someone joins.
 */
export function chooseBooker(
  members: { userId: string; payApps: string[]; reliabilityScore: number }[],
  currentBookerId: string | null,
  organizerId: string,
): string {
  const hasUber = (m: { payApps: string[] }) => m.payApps.includes("UBER");
  // Only people everyone can pay (if nobody fits, everyone stays in the running).
  const payable = possibleBookers(members);
  const pool = payable.length > 0 ? payable : members;
  const current = pool.find((m) => m.userId === currentBookerId);
  if (current && (hasUber(current) || !pool.some(hasUber))) return current.userId;
  const ranked = [...pool].sort(
    (a, b) =>
      Number(hasUber(b)) - Number(hasUber(a)) ||
      b.reliabilityScore - a.reliabilityScore ||
      Number(b.userId === organizerId) - Number(a.userId === organizerId),
  );
  return ranked[0].userId;
}
