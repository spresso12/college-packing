// Rules for a valid departure window. Pure functions, so they're easy to test.

export const MAX_WINDOW_HOURS = 6; // a wider window rarely leads to a useful match
export const MAX_DAYS_AHEAD = 90;
export const MIN_LEAD_MINUTES = 15; // the window must still be open at least this long

/** Returns an error message, or null if the window is fine. */
export function checkDepartureWindow(earliest: Date, latest: Date, now: Date = new Date()): string | null {
  if (latest.getTime() <= earliest.getTime()) {
    return "The latest departure time must be after the earliest.";
  }
  const hours = (latest.getTime() - earliest.getTime()) / 3_600_000;
  if (hours > MAX_WINDOW_HOURS) {
    return `Keep the departure window to ${MAX_WINDOW_HOURS} hours or less so matches are useful.`;
  }
  if (latest.getTime() < now.getTime() + MIN_LEAD_MINUTES * 60_000) {
    // Within 15 minutes is too soon for anyone to see it and get to the spot.
    return latest.getTime() < now.getTime()
      ? "That time has already passed."
      : `Your latest time needs to be at least ${MIN_LEAD_MINUTES} minutes from now, so others have time to find you.`;
  }
  if (earliest.getTime() > now.getTime() + MAX_DAYS_AHEAD * 86_400_000) {
    return `You can post trips up to ${MAX_DAYS_AHEAD} days ahead.`;
  }
  return null;
}
