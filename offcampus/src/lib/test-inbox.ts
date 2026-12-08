// The TEST INBOX: a pretend email server for trying OffCampus on your laptop.
//
// Turn it on by adding this line to .env (your laptop only):
//   TEST_INBOX=1
// Then restart `npm run dev`. From now on NO real email is sent at all.
// Every email the app would send (sign-in codes, ride notifications) is saved
// in .test-inbox/mail.json instead, and shown at http://localhost:3000/test-inbox.
// So you can sign up as any made-up student, like maya.test@stanford.edu.
//
// Safety: it only works in development on your own computer. On the live site
// (production, or anywhere on Vercel) it is always off, because it would let
// anyone read anyone's sign-in code.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

export type TestEmail = { id: string; to: string; subject: string; text: string; sentAt: string };

/** Pure check, so it can be tested: on only in local development with the flag. */
export function testInboxAllowed(env: Record<string, string | undefined>): boolean {
  return env.TEST_INBOX === "1" && env.NODE_ENV === "development" && !env.VERCEL;
}

export function testInboxOn(): boolean {
  return testInboxAllowed(process.env);
}

const FILE = path.join(process.cwd(), ".test-inbox", "mail.json");
const KEEP = 200; // the newest 200 emails

export function readTestInbox(): TestEmail[] {
  try {
    return JSON.parse(fs.readFileSync(FILE, "utf8")) as TestEmail[];
  } catch {
    return [];
  }
}

export function saveTestEmail(email: { to: string; subject: string; text: string }): void {
  const all = [
    { id: crypto.randomUUID(), to: email.to.toLowerCase(), subject: email.subject, text: email.text, sentAt: new Date().toISOString() },
    ...readTestInbox(),
  ].slice(0, KEEP);
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(all, null, 2));
}

export function clearTestInbox(): void {
  fs.rmSync(FILE, { force: true });
}

/** The 6-digit-ish sign-in code in an email's subject, to show it big. */
export function codeIn(subject: string): string | null {
  return subject.match(/sign-in code:\s*(\S+)/i)?.[1] ?? null;
}
