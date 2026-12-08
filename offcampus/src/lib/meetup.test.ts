import { describe, expect, it } from "vitest";
import { autoMeetingSpot, meetCode, meetingSpotMessage, meetOpensAt, meetProgress, spotNote } from "./meetup";

describe("meetOpensAt", () => {
  const windowStart = new Date("2026-12-12T14:00:00Z");
  it("opens an hour before the pickup time", () => {
    expect(meetOpensAt({ pickupTime: new Date("2026-12-12T14:30:00Z"), windowStart })).toEqual(new Date("2026-12-12T13:30:00Z"));
  });
  it("falls back to the window when no time is set", () => {
    expect(meetOpensAt({ pickupTime: null, windowStart })).toEqual(new Date("2026-12-12T13:00:00Z"));
  });
});

describe("meetProgress", () => {
  it("counts who's here", () => {
    const now = new Date();
    expect(meetProgress([{ atMeetingSpotAt: now }, { atMeetingSpotAt: null }])).toEqual({ here: 1, total: 2, everyoneHere: false });
    expect(meetProgress([{ atMeetingSpotAt: now }, { atMeetingSpotAt: now }])).toEqual({ here: 2, total: 2, everyoneHere: true });
  });
  it("an empty pool isn't 'everyone here'", () => {
    expect(meetProgress([]).everyoneHere).toBe(false);
  });
});


describe("autoMeetingSpot", () => {
  const campus = [
    { id: "aoerc", name: "AOERC", sortOrder: 4 },
    { id: "cromem", name: "Cro Mem turnaround", sortOrder: 1 },
    { id: "faculty", name: "Faculty Club", sortOrder: 3 },
  ];
  const base = { campusSpots: campus, placeSpots: [], terminals: [], riderSpotIds: [], riderTerminals: [] };

  it("leaving campus: the spot most riders picked", () => {
    expect(autoMeetingSpot({ ...base, direction: "FROM_CAMPUS", riderSpotIds: ["aoerc", "faculty", "aoerc", null] })).toEqual({ kind: "spot", spotId: "aoerc" });
  });
  it("a tie goes to the spot listed first", () => {
    expect(autoMeetingSpot({ ...base, direction: "FROM_CAMPUS", riderSpotIds: ["aoerc", "faculty"] })).toEqual({ kind: "spot", spotId: "faculty" });
  });
  it("nobody picked: the first spot", () => {
    expect(autoMeetingSpot({ ...base, direction: "FROM_CAMPUS", riderSpotIds: [null, null] })).toEqual({ kind: "spot", spotId: "cromem" });
  });
  it("back from an airport: the most common terminal, or no guess", () => {
    const airport = { ...base, direction: "TO_CAMPUS" as const, terminals: ["Terminal 1", "Terminal 2"] };
    expect(autoMeetingSpot({ ...airport, riderTerminals: ["Terminal 2", "Terminal 1", "Terminal 2"] })).toEqual({ kind: "terminal", terminal: "Terminal 2" });
    expect(autoMeetingSpot({ ...airport, riderTerminals: [null] })).toBeNull();
  });
  it("back from a city: its first meeting spot, or none", () => {
    const places = [{ id: "alma", name: "Alma St", sortOrder: 2 }, { id: "ptc", name: "Transit Center", sortOrder: 1 }];
    expect(autoMeetingSpot({ ...base, direction: "TO_CAMPUS", placeSpots: places })).toEqual({ kind: "spot", spotId: "ptc" });
    expect(autoMeetingSpot({ ...base, direction: "TO_CAMPUS" })).toBeNull();
  });
});

describe("spot text", () => {
  it("adds the street unless the note already says it", () => {
    expect(spotNote({ meetNote: "In front of AOERC.", street: "Santa Teresa St" })).toBe("In front of AOERC. Car stops on Santa Teresa St.");
    expect(spotNote({ meetNote: "On Santa Teresa St by AOERC.", street: "Santa Teresa St" })).toBe("On Santa Teresa St by AOERC.");
    expect(spotNote({ meetNote: null, street: null })).toBeNull();
  });
  it("builds the chat message", () => {
    expect(meetingSpotMessage("AOERC", "Car stops on Santa Teresa St.", "Maya", "6:30 AM")).toBe(
      "📍 Maya set the meeting spot: AOERC at 6:30 AM. Car stops on Santa Teresa St.",
    );
    expect(meetingSpotMessage("AOERC", null, null, null)).toBe("📍 Meeting spot: AOERC");
  });
});

describe("meetCode", () => {
  it("is the same every time for a pool, and differs between pools", () => {
    expect(meetCode("pool-1")).toEqual(meetCode("pool-1"));
    const codes = new Set(["a", "b", "c", "d", "e", "f"].map((id) => meetCode(`cmx${id}pool`).label));
    expect(codes.size).toBeGreaterThan(1);
    expect(meetCode("pool-1").label).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/);
  });
});
