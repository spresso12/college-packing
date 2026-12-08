// "Add to calendar" for a ride: a Google Calendar link, an Outlook link, and
// an .ics file (Apple Calendar on iPhone and Mac, and most other calendars).
//
// Pure functions (no database), so they're covered by calendar.test.ts.

export type RideEvent = {
  id: string; // the pool id, so re-adding the ride updates the same event
  title: string; // e.g. "Ride to SFO (OffCampus)"
  start: Date; // the leave time
  end: Date;
  location: string; // the meeting spot
  details: string; // plain text: who's riding, link back to the pool
};

/** 2026-12-12T14:30:00.000Z -> "20261212T143000Z" (the format calendars use) */
export function calendarTime(d: Date): string {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/** Opens Google Calendar with the event filled in. The student taps Save. */
export function googleCalendarLink(e: RideEvent): string {
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: e.title,
    dates: `${calendarTime(e.start)}/${calendarTime(e.end)}`,
    details: e.details,
    location: e.location,
  });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

/** Opens Outlook on the web with the event filled in. */
export function outlookCalendarLink(e: RideEvent): string {
  const q = new URLSearchParams({
    path: "/calendar/action/compose",
    rru: "addevent",
    subject: e.title,
    startdt: e.start.toISOString(),
    enddt: e.end.toISOString(),
    body: e.details,
    location: e.location,
  });
  return `https://outlook.live.com/calendar/0/deeplink/compose?${q.toString()}`;
}

/** Text inside an .ics file needs \ , ; and new lines escaped. */
function icsText(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** .ics lines can be at most 75 characters; longer ones continue on the next line after a space. */
function fold(line: string): string {
  const parts: string[] = [];
  for (let i = 0; i < line.length; i += 73) parts.push(line.slice(i, i + 73));
  return parts.join("\r\n ");
}

/**
 * An .ics calendar file with one event and an alert 30 minutes before.
 * Opening it on an iPhone or Mac offers "Add to Calendar".
 */
export function icsFile(e: RideEvent, now: Date = new Date()): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//OffCampus//Rides//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:pool-${e.id}@offcampus`,
    `DTSTAMP:${calendarTime(now)}`,
    `DTSTART:${calendarTime(e.start)}`,
    `DTEND:${calendarTime(e.end)}`,
    `SUMMARY:${icsText(e.title)}`,
    `LOCATION:${icsText(e.location)}`,
    `DESCRIPTION:${icsText(e.details)}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${icsText(e.title)}`,
    "TRIGGER:-PT30M",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}
