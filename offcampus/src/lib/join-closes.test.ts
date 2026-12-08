import { describe, expect, it } from "vitest";
import { JOIN_CLOSES_MINUTES, joinClosesAt } from "./pools";

const at = (hhmm: string) => new Date(`2026-12-10T${hhmm}:00Z`);

describe("joinClosesAt", () => {
  it("closes at the group's set leave time", () => {
    expect(JOIN_CLOSES_MINUTES).toBe(0);
    expect(joinClosesAt({ pickupTime: at("15:05"), windowEnd: at("16:00") })).toEqual(at("15:05"));
  });

  it("without a set time, stays open until the end of the window", () => {
    expect(joinClosesAt({ pickupTime: null, windowEnd: at("16:00") })).toEqual(at("16:00"));
  });
});
