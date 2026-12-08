// Sends email through Resend (resend.com).
//
// TESTING ON YOUR LAPTOP: with TEST_INBOX=1 in .env, nothing is sent and every
// email shows at http://localhost:3000/test-inbox instead (src/lib/test-inbox.ts).
//
// DEVELOPMENT: if AUTH_RESEND_KEY is empty, nothing is sent. The email is
// printed in the terminal where `npm run dev` is running, so you can click the
// sign-in link from there.

import { saveTestEmail, testInboxOn } from "@/lib/test-inbox";

type Email = {
  to: string;
  subject: string;
  html: string;
  text: string;
};

export async function sendEmail(email: Email): Promise<void> {
  // Pretend email server: keep it on the laptop, send nothing.
  if (testInboxOn()) {
    saveTestEmail(email);
    return;
  }

  const apiKey = process.env.AUTH_RESEND_KEY;

  if (!apiKey) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("AUTH_RESEND_KEY is not set, so OffCampus can't send email.");
    }
    console.log(
      [
        "",
        "──────────── DEV EMAIL (not actually sent) ────────────",
        `To:      ${email.to}`,
        `Subject: ${email.subject}`,
        "",
        email.text,
        "──────────────────────────────────────────────────────────",
        "",
      ].join("\n"),
    );
    return;
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM ?? "OffCampus <onboarding@resend.dev>",
      to: email.to,
      subject: email.subject,
      html: email.html,
      text: email.text,
    }),
  });

  if (!res.ok) {
    // Don't include the response body in the error: it may echo the address.
    throw new Error(`Resend rejected the email (HTTP ${res.status}).`);
  }
}

/** The sign-in email. Kept plain so it lands in the inbox, not spam. */
export function signInEmail(url: string, code: string): Omit<Email, "to"> {
  return {
    subject: `Your OffCampus sign-in code: ${code}`,
    text: `Sign in to OffCampus:\n${url}\n\nOr type this code in the app: ${code}\n\nExpires in 15 minutes. Didn't ask for it? Ignore this email.`,
    html: `
      <div style="font-family:-apple-system,Segoe UI,sans-serif;max-width:420px;margin:auto;padding:24px">
        <h2 style="margin:0 0 12px">Sign in to OffCampus</h2>
        <p>Tap the button, or type this code in the app. Expires in 15 minutes.</p>
        <p style="font-family:ui-monospace,Menlo,monospace;font-size:28px;letter-spacing:6px;font-weight:700;margin:16px 0">${code}</p>
        <p style="margin:24px 0">
          <a href="${url}" style="background:#8C1515;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:600">Sign in</a>
        </p>
        <p style="color:#64748b;font-size:13px">If you didn't ask for this, you can ignore this email.</p>
      </div>`,
  };
}
