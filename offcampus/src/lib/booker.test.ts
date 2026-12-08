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
    expect(chooseBooker([maya, jordan, priya], null, "maya")).toBe("priya");
  });
  it("picks a new booker when the old one left", () => {
    expect(chooseBooker([jordan, priya], "maya", "jordan")).toBe("priya");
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
