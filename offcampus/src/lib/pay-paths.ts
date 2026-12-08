// Can these riders actually split the fare? Pure functions, tested in pay-paths.test.ts.
//
// The booker pays for the car. Every other rider has to get their share to
// the booker, in one of two ways:
//   - Uber Split Fare: both of them have Uber (Uber charges the rider itself), or
//   - sending money: they share Venmo, Cash App or Zelle.
// (Lyft has no way to split or send money, so it doesn't count here.)
//
// Example: Maya only has Uber, Sia has Venmo/Cash App/Zelle but not Uber.
// Maya can't pay Sia and Sia can't pay Maya, so they can't ride together.

type Payer = { payApps: readonly string[] };

/** The apps that can send money from one person to another. */
export const SEND_APPS = ["VENMO", "CASH_APP", "ZELLE"] as const;

const hasUber = (p: Payer) => p.payApps.includes("UBER");

/** Can `payer` send money to `receiver` (a shared Venmo, Cash App or Zelle)? */
export function canSendTo(payer: Payer, receiver: Payer): boolean {
  return SEND_APPS.some((app) => payer.payApps.includes(app) && receiver.payApps.includes(app));
}

/** Can this rider get their share to this booker, one way or the other? */
export function canPayBooker(rider: Payer, booker: Payer): boolean {
  return (hasUber(rider) && hasUber(booker)) || canSendTo(rider, booker);
}

/** Everyone who could book: every other rider can pay them. */
export function possibleBookers<T extends Payer>(people: T[]): T[] {
  return people.filter((booker) => people.every((rider) => rider === booker || canPayBooker(rider, booker)));
}

/** Is there any way for this group to split the fare? */
export function canSplitFare(people: Payer[]): boolean {
  return people.length <= 1 || possibleBookers(people).length > 0;
}

/** Riders who'd pay this booker outside Uber: no Uber, or they chose to. */
export function paysBookerDirectly(rider: Payer & { payDirect?: boolean }): boolean {
  return Boolean(rider.payDirect) || !hasUber(rider);
}

/**
 * Can this ride use Uber Split Fare? The booker needs Uber. Riders with Uber
 * accept the Split Fare; riders without it send their share with a shared
 * Venmo, Cash App or Zelle instead.
 */
export function uberSplitWorks(booker: Payer, riders: Payer[]): boolean {
  return hasUber(booker) && riders.every((r) => hasUber(r) || canSendTo(r, booker));
}

/** Can every rider pay this booker back with Venmo, Cash App or Zelle? */
export function payBackWorks(booker: Payer, riders: Payer[]): boolean {
  return riders.every((r) => canSendTo(r, booker));
}

/**
 * How a group splits by default, so nobody has to set it up:
 *   - everyone has Uber: Uber Split Fare,
 *   - otherwise "pay me back" (one simple way for everyone),
 *   - unless some riders can only use Split Fare: then Split Fare, and the
 *     riders without Uber pay the booker directly.
 */
export function defaultSplit(booker: Payer, riders: Payer[]): "UBER_SPLIT_FARE" | "PAY_BOOKER" {
  if (!hasUber(booker)) return "PAY_BOOKER";
  if (riders.every(hasUber)) return "UBER_SPLIT_FARE";
  return payBackWorks(booker, riders) ? "PAY_BOOKER" : "UBER_SPLIT_FARE";
}
