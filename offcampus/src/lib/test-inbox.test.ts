import { describe, expect, it } from "vitest";
import { codeIn, testInboxAllowed } from "./test-inbox";

describe("testInboxAllowed", () => {
  it("is on only in local development with TEST_INBOX=1", () => {
    expect(testInboxAllowed({ TEST_INBOX: "1", NODE_ENV: "development" })).toBe(true);
  });
  it("is never on for the live site", () => {
    expect(testInboxAllowed({ TEST_INBOX: "1", NODE_ENV: "production" })).toBe(false);
    expect(testInboxAllowed({ TEST_INBOX: "1", NODE_ENV: "development", VERCEL: "1" })).toBe(false);
    expect(testInboxAllowed({ TEST_INBOX: "1", NODE_ENV: "test" })).toBe(false);
  });
  it("is off unless asked for", () => {
    expect(testInboxAllowed({ NODE_ENV: "development" })).toBe(false);
    expect(testInboxAllowed({ TEST_INBOX: "true", NODE_ENV: "development" })).toBe(false);
  });
});

describe("codeIn", () => {
  it("finds the sign-in code", () => {
    expect(codeIn("Your OffCampus sign-in code: 482913")).toBe("482913");
    expect(codeIn("Jordan sent a message")).toBeNull();
  });
});
