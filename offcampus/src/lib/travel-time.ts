// How long the drive takes, so the calendar event is the right length.
//
// This is an ESTIMATE, not live traffic: road distance (straight line × 1.3,
// as in cost.ts) at a typical Bay Area speed for that hour and day.
//   Weekday rush hours (7–10am, 3–7pm): slow
//   Other daytime hours and weekends:    medium
//   Late night / early morning (9pm–6am): fast
// Plus a few minutes for pickup and drop-off, rounded up to 5 minutes.
// Pure functions, tested in travel-time.test.ts.
import { ROAD_FACTOR } from "./cost";

/** Average speeds in km/h, door to door (includes lights, ramps, slowdowns). */
export const SPEEDS_KMH = { rush: 32, day: 45, night: 60 } as const;
/** Getting in the car, finding the curb, airport loops. */
export const CURB_MINUTES = 10;

/** The school-local hour (0–23) and weekday (0 = Sunday) of a moment. */
function localHourAndDay(when: Date, timeZone: string): { hour: number; day: number } {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", hourCycle: "h23", weekday: "short" }).formatToParts(when);
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 12);
  const weekday = parts.find((p) => p.type === "weekday")?.value ?? "Mon";
  return { hour, day: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(weekday) };
}

/** Which kind of traffic to expect when leaving at `when`. */
export function trafficAt(when: Date, timeZone: string): keyof typeof SPEEDS_KMH {
  const { hour, day } = localHourAndDay(when, timeZone);
  if (hour >= 21 || hour < 6) return "night";
  const weekday = day >= 1 && day <= 5;
  if (weekday && ((hour >= 7 && hour < 10) || (hour >= 15 && hour < 19))) return "rush";
  return "day";
}

/** Estimated minutes for the ride, rounded up to 5 (at least 15). */
export function estimateDriveMinutes(straightLineKm: number, when: Date, timeZone: string): number {
  const roadKm = straightLineKm * ROAD_FACTOR;
  const minutes = (roadKm / SPEEDS_KMH[trafficAt(when, timeZone)]) * 60 + CURB_MINUTES;
  return Math.max(15, Math.ceil(minutes / 5) * 5);
}
