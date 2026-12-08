import { describe, expect, it } from "vitest";
import { calendarTime, googleCalendarLink, icsFile, outlookCalendarLink, type RideEvent } from "./calendar";

const ride: RideEvent = {
  id: "pool123",
  title: "Ride to SFO (OffCampus)",
  start: new Date("2026-12-12T14:30:00Z"),
  end: new Date("2026-12-12T15:30:00Z"),
  location: "Tresidder Union, by the bike racks",
  details: "Riding with Maya; Jordan\nhttps://offcampusrides.com/pools/pool123",
};

describe("calendar", () => {
  it("formats times the way calendars expect", () => {
    expect(calendarTime(ride.start)).toBe("20261212T143000Z");
  });

  it("builds a Google Calendar link", () => {
    const url = new URL(googleCalendarLink(ride));
    expect(url.searchParams.get("action")).toBe("TEMPLATE");
    expect(url.searchParams.get("dates")).toBe("20261212T143000Z/20261212T153000Z");
    expect(url.searchParams.get("location")).toBe(ride.location);
  });

  it("builds an Outlook link", () => {
    const url = new URL(outlookCalendarLink(ride));
    expect(url.searchParams.get("subject")).toBe(ride.title);
    expect(url.searchParams.get("startdt")).toBe("2026-12-12T14:30:00.000Z");
  });

  it("builds an .ics file with a 30-minute alert and escaped text", () => {
    const ics = icsFile(ride, new Date("2026-12-10T00:00:00Z"));
    expect(ics).toContain("DTSTART:20261212T143000Z");
    expect(ics).toContain("TRIGGER:-PT30M");
    expect(ics).toContain("LOCATION:Tresidder Union\\, by the bike racks");
    expect(ics).toContain("Riding with Maya\\; Jordan\\n");
    expect(ics.split("\r\n").every((line) => line.length <= 75)).toBe(true);
  });
});
