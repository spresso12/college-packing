// Splitting the real fare, and the links riders use to pay.
//
// OffCampus never moves money. It only:
//   - works out who owes what,
//   - opens Uber / Lyft / Venmo / Cash App with the details filled in,
//   - keeps track of who says they've paid.
// Pure functions, tested in payments.test.ts.

/** Everyone in the car, for splitting the fare. */
export type Payer = { userId: string; partySize: number };

/**
 * Splits `totalCents` by seats: someone bringing a friend pays for 2.
 * Riders' shares are rounded UP to the cent; the booker's share is whatever
 * is left, so the booker is never short (at most a few cents ahead).
 * Returns cents per userId.
 */
export function splitFare(totalCents: number, payers: Payer[], bookerId: string): Map<string, number> {
  const seats = payers.reduce((sum, p) => sum + p.partySize, 0);
  const shares = new Map<string, number>();
  if (seats === 0) return shares;
  let others = 0;
  for (const p of payers) {
    if (p.userId === bookerId) continue;
    const cents = Math.ceil((totalCents * p.partySize) / seats);
    shares.set(p.userId, cents);
    others += cents;
  }
  if (payers.some((p) => p.userId === bookerId)) shares.set(bookerId, Math.max(0, totalCents - others));
  return shares;
}

/** "$58.40" or "58" -> 5840 cents. Returns null for anything that isn't a sensible fare. */
export function parseDollars(input: string): number | null {
  const cleaned = input.trim().replace(/[$,\s]/g, "");
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(cleaned)) return null;
  const cents = Math.round(Number(cleaned) * 100);
  return cents > 0 && cents <= 100_000 ? cents : null;
}

// ── Phone numbers (only shared with the booker of a pool, if the rider opts in) ──

/** Keeps digits and a leading +. Accepts 10-digit US numbers or + and 8–15 digits. */
export function normalizePhone(input: string): string | null {
  const trimmed = input.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("+")) return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return null;
}

/** "+16505551234" -> "(650) 555-1234" for US numbers; others unchanged. */
export function formatPhone(phone: string): string {
  const m = phone.match(/^\+1(\d{3})(\d{3})(\d{4})$/);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : phone;
}

// ── Payment handles (the booker's, shown to their pool only) ──

/** "@Maya-Lee" or "venmo.com/Maya-Lee" -> "Maya-Lee". Null if it doesn't look like a Venmo username. */
export function normalizeVenmo(input: string): string | null {
  const name = input.trim().replace(/^https?:\/\/(www\.)?venmo\.com\/(u\/)?/i, "").replace(/^@/, "");
  return /^[A-Za-z0-9_-]{5,30}$/.test(name) ? name : null;
}

/** "$mayalee" or "cash.app/$mayalee" -> "mayalee". */
export function normalizeCashtag(input: string): string | null {
  const tag = input.trim().replace(/^https?:\/\/cash\.app\//i, "").replace(/^\$/, "");
  return /^[A-Za-z][A-Za-z0-9_-]{0,19}$/.test(tag) ? tag : null;
}

/** A Zelle contact is an email or a phone number. */
export function normalizeZelle(input: string): string | null {
  const v = input.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && v.length <= 100) return v.toLowerCase();
  return normalizePhone(v);
}

// ── Deep links ──

type Point = { lat: number; lng: number; name: string };

/** "current" = the phone's own location (GPS), filled in by the Uber/Lyft app. */
type Pickup = Point | "current";

/**
 * Opens the Uber app (or m.uber.com in a browser) with pickup and drop-off
 * filled in. Pickup is normally the meeting spot's curb point; "current"
 * (used only when no spot is set) lets Uber use the phone's GPS.
 *
 * Uses Uber's current universal link (developer.uber.com/docs/deep-linking):
 *   https://m.uber.com/looking?pickup={...}&drop[0]={...}
 * where each place is a small JSON object: latitude, longitude, and a name
 * (addressLine1). Unlike the older /ul/ link, the website keeps the places
 * too, not just the phone app.
 */
export function uberLink(pickup: Pickup, dropoff: Point): string {
  const place = (p: Point) => JSON.stringify({ latitude: p.lat, longitude: p.lng, addressLine1: p.name });
  const q = new URLSearchParams();
  q.set("pickup", pickup === "current" ? "my_location" : place(pickup));
  q.set("drop[0]", place(dropoff));
  // URLSearchParams writes spaces as "+", which Uber shows literally: use %20.
  return `https://m.uber.com/looking?${q.toString().replace(/\+/g, "%20")}`;
}

/** Opens the Lyft app (or lyft.com) with the destination filled in. Without a pickup, Lyft uses your current location. */
export function lyftLink(pickup: Pickup, dropoff: Point): string {
  const q = new URLSearchParams({ id: "lyft" });
  if (pickup !== "current") {
    q.set("pickup[latitude]", String(pickup.lat));
    q.set("pickup[longitude]", String(pickup.lng));
  }
  q.set("destination[latitude]", String(dropoff.lat));
  q.set("destination[longitude]", String(dropoff.lng));
  return `https://lyft.com/ride?${q.toString()}`;
}

const dollars = (cents: number) => (cents / 100).toFixed(2);

/** Opens Venmo with a payment to `username` prefilled. The rider still taps Pay. */
export function venmoLink(username: string, cents: number | null, note: string): string {
  // Without an amount (fare not known yet) it opens a payment to them, amount blank.
  const q = new URLSearchParams({ txn: "pay", recipients: username, ...(cents != null ? { amount: dollars(cents) } : {}), note });
  return `https://venmo.com/?${q.toString()}`;
}

/** Opens Cash App with a payment to $cashtag prefilled (amount too, once known). */
export function cashAppLink(cashtag: string, cents: number | null): string {
  return `https://cash.app/$${encodeURIComponent(cashtag)}${cents != null ? `/${dollars(cents)}` : ""}`;
}
