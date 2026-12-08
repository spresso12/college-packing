import { describe, expect, it } from "vitest";
import { domainFromEmail, emailMatchesSchoolDomain } from "./email-domain";

describe("domainFromEmail", () => {
  it("returns the lowercase domain", () => {
    expect(domainFromEmail("Ann.Lee@Stanford.EDU")).toBe("stanford.edu");
  });

  it("ignores surrounding spaces", () => {
    expect(domainFromEmail("  ann@stanford.edu ")).toBe("stanford.edu");
  });

  it("rejects things that aren't emails", () => {
    for (const bad of ["", "ann", "@stanford.edu", "ann@", "ann@stanford", "a@b@stanford.edu", "ann@stan ford.edu"]) {
      expect(domainFromEmail(bad)).toBeNull();
    }
  });
});

describe("emailMatchesSchoolDomain", () => {
  it("accepts the exact school domain", () => {
    expect(emailMatchesSchoolDomain("ann@stanford.edu", "stanford.edu")).toBe(true);
  });

  it("rejects other schools and look-alike domains", () => {
    expect(emailMatchesSchoolDomain("ann@berkeley.edu", "stanford.edu")).toBe(false);
    expect(emailMatchesSchoolDomain("ann@stanford.edu.evil.com", "stanford.edu")).toBe(false);
    expect(emailMatchesSchoolDomain("ann@notstanford.edu", "stanford.edu")).toBe(false);
  });

  it("does not accept subdomains", () => {
    expect(emailMatchesSchoolDomain("ann@alumni.stanford.edu", "stanford.edu")).toBe(false);
  });
});
