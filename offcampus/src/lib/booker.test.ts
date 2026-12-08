import { describe, expect, it } from "vitest";
import { chooseBooker } from "./booker";

const maya = { userId: "maya", payApps: ["UBER", "VENMO"], reliabilityScore: 90 };
const jordan = { userId: "jordan", payApps: ["VENMO"], reliabilityScore: 100 };
const priya = { userId: "priya", payApps: ["UBER"], reliabilityScore: 100 };

describe("chooseBooker", () => {
  it("keeps the current booker if they have Uber", () => {
    expect(chooseBooker([maya, priya], "maya", "maya")).toBe("maya");
  });
  it("moves booking to someone with Uber", () => {
    expect(chooseBooker([jordan, maya], "jordan", "jordan")).toBe("maya");
  });
  it("prefers the most reliable rider with Uber", () => {
    const sam = { userId: "sam", payApps: ["UBER", "VENMO"], reliabilityScore: 100 };
    expect(chooseBooker([maya, sam], null, "maya")).toBe("sam");
  });
  it("picks someone everyone can pay, even if they're less reliable", () => {
    // Jordan only has Venmo, so Priya (Uber only) can't be paid by Jordan. Maya can.
    expect(chooseBooker([maya, jordan, priya], null, "priya")).toBe("maya");
  });
  it("picks a new booker when the old one left", () => {
    expect(chooseBooker([jordan, maya], "sam", "jordan")).toBe("maya");
  });
  it("keeps the current booker when nobody has Uber", () => {
    const sam = { userId: "sam", payApps: ["VENMO"], reliabilityScore: 100 };
    expect(chooseBooker([jordan, sam], "sam", "jordan")).toBe("sam");
  });
  it("breaks ties with the organizer", () => {
    const a = { userId: "a", payApps: ["UBER"], reliabilityScore: 100 };
    expect(chooseBooker([priya, a], null, "a")).toBe("a");
  });
});
