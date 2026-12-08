import { describe, expect, it } from "vitest";
import { AIRPORT_MEET_NOTE, airportMeetNote, airportMeetSpot } from "./meetup";

describe("airportMeetNote", () => {
  it("gives each SFO terminal its own pickup", () => {
    expect(airportMeetNote("sfo", "Terminal 2")).toContain("Uber and Lyft pick up for Terminal 2");
    expect(airportMeetNote("sfo", "International")).toContain("Zone 14 sign");
  });
  it("knows both SJC terminals", () => {
    expect(airportMeetNote("sjc", "Terminal A")).toContain("Stop 1");
    expect(airportMeetNote("sjc", "Terminal B")).toContain("Stop 8 sign");
  });
  it("falls back to the general note", () => {
    expect(airportMeetNote("oak", "Terminal 1")).toBe(AIRPORT_MEET_NOTE);
    expect(airportMeetNote(null, "Terminal 1")).toBe(AIRPORT_MEET_NOTE);
  });
});

describe("airportMeetSpot", () => {
  it("names the exact sign for a known terminal", () => {
    expect(airportMeetSpot({ slug: "sfo", name: "SFO" }, "Terminal 3").spot).toBe("SFO Terminal 3 Uber/Lyft pickup: Domestic Garage Level 5, Zone E");
  });
  it("falls back to the terminal's arrivals for an unknown airport", () => {
    expect(airportMeetSpot({ slug: "oak", name: "Oakland" }, "Terminal 1").spot).toBe("Oakland, Terminal 1 arrivals");
  });
});
