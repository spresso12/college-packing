import { afterEach, describe, expect, it, vi } from "vitest";

// password-login talks to the database; these tests only check the email list.
vi.mock("@/lib/password-login", () => ({ makeSignInToken: async () => "token" }));
import { isReviewEmail, reviewSignInToken } from "./app-review";

describe("code sign-in accounts", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("accepts every email in the comma-separated list, with the one code", async () => {
    vi.stubEnv("APP_REVIEW_EMAIL", "Tester1@stanford.edu, tester2@stanford.edu");
    vi.stubEnv("APP_REVIEW_CODE", "ABCD-EFGH-JKLM-NPQR");
    expect(isReviewEmail("tester1@stanford.edu")).toBe(true);
    expect(isReviewEmail("tester2@stanford.edu")).toBe(true);
    expect(isReviewEmail("someone@stanford.edu")).toBe(false);
    expect(await reviewSignInToken("tester2@stanford.edu", "ABCDEFGHJKLMNPQR")).toBe("token");
    expect(await reviewSignInToken("tester2@stanford.edu", "WRONGCODE1234")).toBeNull();
  });

  it("is off without a long enough code", () => {
    vi.stubEnv("APP_REVIEW_EMAIL", "tester1@stanford.edu");
    vi.stubEnv("APP_REVIEW_CODE", "SHORT");
    expect(isReviewEmail("tester1@stanford.edu")).toBe(false);
  });
});
