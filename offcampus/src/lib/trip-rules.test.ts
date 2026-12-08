import { describe, expect, it } from "vitest";
import { checkDepartureWindow } from "./trip-rules";

const now = new Date("2026-12-07T17:00:00Z");
const at = (iso: string) => new Date(iso);

describe("checkDepartureWindow", () => {
  it("accepts a normal future window", () => {
    expect(checkDepartureWindow(at("2026-12-08T14:00:00Z"), at("2026-12-08T16:00:00Z"), now)).toBeNull();
  });

  it("rejects latest before (or equal to) earliest", () => {
    expect(checkDepartureWindow(at("2026-12-08T16:00:00Z"), at("2026-12-08T14:00:00Z"), now)).toMatch(/after/);
    expect(checkDepartureWindow(at("2026-12-08T14:00:00Z"), at("2026-12-08T14:00:00Z"), now)).toMatch(/after/);
  });

  it("rejects windows longer than 6 hours", () => {
    expect(checkDepartureWindow(at("2026-12-08T08:00:00Z"), at("2026-12-08T14:30:00Z"), now)).toMatch(/6 hours/);
  });

  it("rejects windows that are over", () => {
    expect(checkDepartureWindow(at("2026-12-07T10:00:00Z"), at("2026-12-07T12:00:00Z"), now)).toMatch(/passed/);
  });

  it("allows a window that started but is still open", () => {
    expect(checkDepartureWindow(at("2026-12-07T16:30:00Z"), at("2026-12-07T18:00:00Z"), now)).toBeNull();
  });

  it("rejects trips more than 90 days out", () => {
    expect(checkDepartureWindow(at("2027-04-01T14:00:00Z"), at("2027-04-01T15:00:00Z"), now)).toMatch(/90 days/);
  });
});
