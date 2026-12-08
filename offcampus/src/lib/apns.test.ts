import { describe, expect, it } from "vitest";
import crypto from "node:crypto";
import { apnsPayload, isDeviceToken, providerToken, resultOf } from "./apns";

describe("isDeviceToken", () => {
  it("accepts Apple's hex tokens", () => {
    expect(isDeviceToken("a".repeat(64))).toBe(true);
    expect(isDeviceToken("0123456789ABCDEF".repeat(4))).toBe(true);
  });
  it("rejects anything else", () => {
    expect(isDeviceToken("short")).toBe(false);
    expect(isDeviceToken("g".repeat(64))).toBe(false);
    expect(isDeviceToken("a".repeat(63) + "/")).toBe(false);
    expect(isDeviceToken(123)).toBe(false);
    expect(isDeviceToken(undefined)).toBe(false);
  });
});

describe("apnsPayload", () => {
  const read = (url: string, body = "hi") => JSON.parse(apnsPayload({ title: "T", body, url }));

  it("opens the notification's page", () => {
    const p = read("/messages/abc");
    expect(p.path).toBe("/messages/abc");
    expect(p.aps.alert).toEqual({ title: "T", body: "hi" });
    expect(p.aps.sound).toBe("default");
  });
  it("keeps the query string", () => {
    expect(read("/pools/abc?joined=1").path).toBe("/pools/abc?joined=1");
  });
  it("never links to another website", () => {
    expect(read("https://evil.example/x").path).toBe("/notifications");
    expect(read("//evil.example/x").path).toBe("/notifications");
  });
  it("shortens very long messages (Apple allows 4 KB)", () => {
    const p = read("/", "x".repeat(5000));
    expect(p.aps.alert.body.length).toBe(300);
    expect(apnsPayload({ title: "t".repeat(500), body: "b".repeat(5000), url: "/" }).length).toBeLessThan(4096);
  });
});

describe("resultOf", () => {
  it("reads Apple's answers", () => {
    expect(resultOf(200)).toBe("sent");
    expect(resultOf(410, "Unregistered")).toBe("gone");
    expect(resultOf(400, "BadDeviceToken")).toBe("gone");
    expect(resultOf(403, "InvalidProviderToken")).toBe("failed"); // our key's fault, not the phone's
    expect(resultOf(500)).toBe("failed");
  });
});

describe("providerToken", () => {
  it("is a valid ES256 signature Apple can check", () => {
    const { privateKey, publicKey } = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
    const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    // Stored on Vercel with "\n" text instead of line breaks: still works.
    const jwt = providerToken("KEY1234567", "TEAM123456", pem.replace(/\n/g, "\\n"), 1_700_000_000_000);
    const [header, claims, signature] = jwt.split(".");
    expect(JSON.parse(Buffer.from(header, "base64url").toString())).toEqual({ alg: "ES256", kid: "KEY1234567" });
    expect(JSON.parse(Buffer.from(claims, "base64url").toString())).toEqual({ iss: "TEAM123456", iat: 1_700_000_000 });
    const ok = crypto.verify(
      "sha256",
      Buffer.from(`${header}.${claims}`),
      { key: publicKey, dsaEncoding: "ieee-p1363" },
      Buffer.from(signature, "base64url"),
    );
    expect(ok).toBe(true);
  });
});
