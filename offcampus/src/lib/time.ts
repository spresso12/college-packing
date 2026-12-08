// Time helpers.
//
// The database stores every time in UTC. Students think in their school's
// local time ("6am on Friday"), so we convert at the edges:
//   form input (local)  --zonedToUtc-->  database (UTC)  --format*-->  screen (local)
//
// We use the built-in Intl API instead of a date library to keep things small.

const pad = (n: number) => String(n).padStart(2, "0");

/** What a wall clock in `timeZone` shows at this moment. */
function wallClock(date: Date, timeZone: string) {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

/** How many minutes `timeZone` is ahead of UTC at this moment (California in winter: -480). */
function offsetMinutes(date: Date, timeZone: string): number {
  const w = wallClock(date, timeZone);
  const wallAsUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);
  const wholeSeconds = Math.floor(date.getTime() / 1000) * 1000;
  return Math.round((wallAsUtc - wholeSeconds) / 60_000);
}

export function isDateString(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function isTimeString(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

/**
 * Converts a local date + time in `timeZone` into a real moment (UTC).
 * zonedToUtc("2026-12-12", "06:00", "America/Los_Angeles") -> 2026-12-12T14:00:00Z
 */
export function zonedToUtc(dateStr: string, timeStr: string, timeZone: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  const [hh, mm] = timeStr.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  let result = guess - offsetMinutes(new Date(guess), timeZone) * 60_000;
  // A second pass fixes the rare case where daylight saving time changes
  // between our guess and the real answer.
  result = guess - offsetMinutes(new Date(result), timeZone) * 60_000;
  return new Date(result);
}

/** "YYYY-MM-DD" for this moment in `timeZone`. */
export function localDateString(date: Date, timeZone: string): string {
  const w = wallClock(date, timeZone);
  return `${w.year}-${pad(w.month)}-${pad(w.day)}`;
}

/** "HH:MM" (24-hour) for this moment in `timeZone`. */
export function localTimeString(date: Date, timeZone: string): string {
  const w = wallClock(date, timeZone);
  return `${pad(w.hour)}:${pad(w.minute)}`;
}

/** The hour (0–23) on the local clock. Used to spot late-night trips. */
export function localHour(date: Date, timeZone: string): number {
  return wallClock(date, timeZone).hour;
}

/** addDays("2026-12-31", 1) -> "2027-01-01" */
export function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** "6:30 AM" */
export function formatTime(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" }).format(date);
}

/** "6:30 AM – 8:00 AM" */
export function formatWindow(start: Date, end: Date, timeZone: string): string {
  return `${formatTime(start, timeZone)} – ${formatTime(end, timeZone)}`;
}

/** "Today", "Tomorrow", or "Sat, Dec 12" */
export function formatDayLabel(date: Date, timeZone: string, now: Date = new Date()): string {
  const day = localDateString(date, timeZone);
  const today = localDateString(now, timeZone);
  if (day === today) return "Today";
  if (day === addDays(today, 1)) return "Tomorrow";
  return new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short", month: "short", day: "numeric" }).format(date);
}
