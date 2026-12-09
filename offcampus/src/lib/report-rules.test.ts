import { describe, expect, it } from "vitest";
import { reportModeFor } from "./report-rules";

const at = (min: number) => new Date(Date.UTC(2026, 11, 12, 12, min));
const inRide = { status: "APPROVED", leftAt: null };

describe("reportModeFor", () => {
  it("lets riders in the same ride report each other", () => {
    expect(reportModeFor(inRide, inRide)).toBe("rode");
  });
  it("lets the riders still in it rate someone who left", () => {
    expect(reportModeFor(inRide, { status: "LEFT", leftAt: at(0), leaveReason: "plans_changed" })).toBe("left");
  });
  it("never lets anyone rate a rider whose flight changed (not their fault)", () => {
    expect(reportModeFor(inRide, { status: "LEFT", leftAt: at(0), leaveReason: "flight_delayed" })).toBeNull();
  });
  it("lets someone who left later rate the one who left first, not the other way round", () => {
    const first = { status: "LEFT", leftAt: at(0), leaveReason: "other" };
    const later = { status: "LEFT", leftAt: at(10), leaveReason: "other" };
    expect(reportModeFor(later, first)).toBe("left");
    expect(reportModeFor(first, later)).toBeNull();
  });
  it("doesn't let people who were never in the ride report", () => {
    expect(reportModeFor({ status: "REQUESTED", leftAt: null }, inRide)).toBeNull();
    expect(reportModeFor(undefined, inRide)).toBeNull();
  });
});
