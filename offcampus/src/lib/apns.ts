// iPhone app notifications, sent through Apple's push service (APNs).
// Each phone that turned notifications on in the app has a "device token"
// (saved as AppPushToken). We send Apple a small message for that token and
// Apple shows it on the phone, even when OffCampus is closed.
//
// Setup (once, after joining the Apple Developer Program), see IOS_APP_STORE.md:
//   developer.apple.com → Certificates, IDs & Profiles → Keys → "+" →
//   tick "Apple Push Notifications service (APNs)" → download the .p8 file.
// Then set these on Vercel (Production):
//   APNS_KEY_ID       the key's 10-letter ID
//   APNS_TEAM_ID      your 10-letter Team ID (top right of the developer site)
//   APNS_PRIVATE_KEY  the whole text of the .p8 file
//   APNS_BUNDLE_ID    optional, defaults to app.offcampus.ios
// Without them, app notifications are simply off and students get email.
//
// Uses only Node's built-in http2 and crypto, no extra packages.
import http2 from "node:http2";
import crypto from "node:crypto";

export function apnsEnabled(): boolean {
  return Boolean(process.env.APNS_KEY_ID && process.env.APNS_TEAM_ID && process.env.APNS_PRIVATE_KEY);
}

const bundleId = () => process.env.APNS_BUNDLE_ID || "app.offcampus.ios";

/** Apple device tokens are hex text (64 characters today; allow some room). */
export function isDeviceToken(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{64,200}$/i.test(value);
}

/**
 * The login for Apple's push service: a short signed note (a "JWT") saying
 * "this is team X, key Y". Apple rejects ones older than an hour, and also
 * dislikes new ones more often than every 20 minutes, so we reuse each for 40.
 */
let cached: { jwt: string; madeAt: number; keyId: string } | null = null;
export function providerToken(
  keyId = process.env.APNS_KEY_ID!,
  teamId = process.env.APNS_TEAM_ID!,
  privateKey = process.env.APNS_PRIVATE_KEY!,
  now = Date.now(),
): string {
  if (cached && cached.keyId === keyId && now - cached.madeAt < 40 * 60_000) return cached.jwt;
  const part = (obj: object) => Buffer.from(JSON.stringify(obj)).toString("base64url");
  const unsigned = `${part({ alg: "ES256", kid: keyId })}.${part({ iss: teamId, iat: Math.floor(now / 1000) })}`;
  // Vercel settings sometimes store the key's line breaks as "\n" text.
  const key = privateKey.replace(/\\n/g, "\n");
  const signature = crypto.sign("sha256", Buffer.from(unsigned), { key, dsaEncoding: "ieee-p1363" });
  const jwt = `${unsigned}.${signature.toString("base64url")}`;
  cached = { jwt, madeAt: now, keyId };
  return jwt;
}

export type AppNotification = { title: string; body: string; url: string };

/**
 * What Apple delivers to the phone. "path" is the page to open when tapped
 * (the app only opens paths on our own site, see AppDelegate.swift).
 */
export function apnsPayload(n: AppNotification): string {
  const shorten = (text: string, max: number) => (text.length > max ? text.slice(0, max - 1) + "…" : text);
  // Only a page on our site: "/messages/abc", never "https://other.site" or "//other.site".
  let path = "/notifications";
  try {
    const u = new URL(n.url, "https://x.invalid");
    if (u.origin === "https://x.invalid") path = u.pathname + u.search;
  } catch {}
  return JSON.stringify({
    aps: {
      alert: { title: shorten(n.title, 100), body: shorten(n.body, 300) },
      sound: "default",
      "thread-id": path, // groups one chat's messages together on the lock screen
    },
    path,
  });
}

export type SendResult = "sent" | "gone" | "failed";

/** What Apple's answer means for this token. */
export function resultOf(status: number, reason?: string): SendResult {
  if (status === 200) return "sent";
  // The app was deleted, notifications were turned off, or the token is from
  // another app or server: forget it (the app saves a new one next time).
  if (status === 410 || reason === "BadDeviceToken" || reason === "Unregistered" || reason === "DeviceTokenNotForTopic") {
    return "gone";
  }
  return "failed";
}

/** Sends one notification to one phone. Never throws. */
export function sendToPhone(token: string, sandbox: boolean, n: AppNotification): Promise<SendResult> {
  return new Promise((resolve) => {
    let finished = false;
    const done = (result: SendResult, why?: string) => {
      if (finished) return;
      finished = true;
      if (result === "failed") console.error(`App push failed: ${why ?? "unknown"}`);
      client.close();
      resolve(result);
    };

    const host = sandbox ? "https://api.sandbox.push.apple.com" : "https://api.push.apple.com";
    const client = http2.connect(host);
    client.on("error", (e) => done("failed", e.message));
    client.setTimeout(10_000, () => done("failed", "timeout"));

    let jwt: string;
    try {
      jwt = providerToken();
    } catch (e) {
      return done("failed", `bad APNS_PRIVATE_KEY (${(e as Error).message})`);
    }

    const request = client.request({
      ":method": "POST",
      ":path": `/3/device/${token}`,
      authorization: `bearer ${jwt}`,
      "apns-topic": bundleId(),
      "apns-push-type": "alert",
      "apns-priority": "10",
      "apns-expiration": String(Math.floor(Date.now() / 1000) + 6 * 3600), // give up after 6 hours
    });
    let status = 0;
    let body = "";
    request.on("response", (headers) => (status = Number(headers[":status"])));
    request.setEncoding("utf8");
    request.on("data", (chunk) => (body += chunk));
    request.on("end", () => {
      let reason: string | undefined;
      try {
        reason = body ? (JSON.parse(body) as { reason?: string }).reason : undefined;
      } catch {}
      const result = resultOf(status, reason);
      done(result, `HTTP ${status} ${reason ?? ""}`.trim());
    });
    request.on("error", (e) => done("failed", e.message));
    request.end(apnsPayload(n));
  });
}
