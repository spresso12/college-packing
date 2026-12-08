import { describe, expect, it } from "vitest";
import { reliabilityRgb } from "./reliability-color";

describe("reliability dot color", () => {
  it("is deep green at 100, yellow at 75, orange at 65, red at 50", () => {
    expect(reliabilityRgb(100)).toBe("rgb(21, 128, 61)");
    expect(reliabilityRgb(75)).toBe("rgb(250, 204, 21)");
    expect(reliabilityRgb(65)).toBe("rgb(249, 115, 22)");
    expect(reliabilityRgb(50)).toBe("rgb(239, 68, 68)");
  });

  it("blends smoothly between stops", () => {
    expect(reliabilityRgb(97.5)).toBe("rgb(28, 163, 78)"); // halfway between the top two greens
    expect(reliabilityRgb(98)).not.toBe(reliabilityRgb(97));
  });

  it("gets lighter green as the score drops from 100 to 80", () => {
    const green = (s: number) => Number(reliabilityRgb(s).match(/\d+/g)![1]);
    expect(green(100)).toBeLessThan(green(95));
    expect(green(95)).toBeLessThan(green(90));
    expect(green(90)).toBeLessThan(green(85));
    expect(green(85)).toBeLessThan(green(80));
  });

  it("clamps odd values", () => {
    expect(reliabilityRgb(140)).toBe(reliabilityRgb(100));
    expect(reliabilityRgb(-5)).toBe(reliabilityRgb(0));
  });
});
