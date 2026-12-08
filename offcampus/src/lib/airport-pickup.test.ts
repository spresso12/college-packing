import { describe, expect, it } from "vitest";
import { AIRPORT_MEET_NOTE, airportMeetNote } from "./meetup";

describe("airportMeetNote", () => {
  it("gives each SFO terminal its own pickup", () => {
    expect(airportMeetNote("sfo", "Terminal 2")).toContain("Zone C or D");
    expect(airportMeetNote("sfo", "International")).toContain("Departures level");
  });
  it("knows both SJC terminals", () => {
    expect(airportMeetNote("sjc", "Terminal A")).toContain("Stop 1");
    expect(airportMeetNote("sjc", "Terminal B")).toContain("Stop 8");
  });
  it("falls back to the general note", () => {
    expect(airportMeetNote("oak", "Terminal 1")).toBe(AIRPORT_MEET_NOTE);
    expect(airportMeetNote(null, "Terminal 1")).toBe(AIRPORT_MEET_NOTE);
  });
});
