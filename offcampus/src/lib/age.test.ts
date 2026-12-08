import { describe, expect, it } from "vitest";
import { checkAdult, parseIsoDate } from "./age";

// Use a fixed "today" so tests don't change meaning over time.
// Month is 0-based in JS: new Date(2026, 11, 7) = Dec 7, 2026 (local time).
const today = new Date(2026, 11, 7);

describe("checkAdult", () => {
  it("accepts someone who turned 18 today", () => {
    expect(checkAdult("2008-12-07", today)).toEqual({ ok: true });
  });

  it("rejects someone who turns 18 tomorrow", () => {
    expect(checkAdult("2008-12-08", today)).toEqual({ ok: false, reason: "under18" });
  });

  it("accepts older students", () => {
    expect(checkAdult("2000-01-15", today)).toEqual({ ok: true });
  });

  it("rejects invalid or impossible dates", () => {
    expect(checkAdult("", today)).toEqual({ ok: false, reason: "invalid" });
    expect(checkAdult("2005-02-31", today)).toEqual({ ok: false, reason: "invalid" });
    expect(checkAdult("2030-01-01", today)).toEqual({ ok: false, reason: "invalid" }); // in the future
    expect(checkAdult("1850-01-01", today)).toEqual({ ok: false, reason: "invalid" });
  });
});

describe("parseIsoDate", () => {
  it("parses YYYY-MM-DD", () => {
    expect(parseIsoDate("2004-02-29")).toEqual({ year: 2004, month: 2, day: 29 }); // leap day
  });
  it("rejects other formats", () => {
    expect(parseIsoDate("02/29/2004")).toBeNull();
  });
});
