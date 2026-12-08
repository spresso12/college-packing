import { describe, expect, it } from "vitest";
import { shuttleOf } from "./shuttle";

describe("campus shuttle link", () => {
  it("reads the shuttle from the school's settings", () => {
    expect(shuttleOf({ settings: { shuttle: { name: "Marguerite", url: "https://example.edu/shuttle" } } })).toEqual({
      name: "Marguerite",
      url: "https://example.edu/shuttle",
    });
  });

  it("ignores missing or unsafe links", () => {
    expect(shuttleOf({ settings: null })).toBeNull();
    expect(shuttleOf({ settings: { shuttle: { name: "X", url: "javascript:alert(1)" } } })).toBeNull();
    expect(shuttleOf({ settings: { shuttle: "nope" } })).toBeNull();
  });
});
