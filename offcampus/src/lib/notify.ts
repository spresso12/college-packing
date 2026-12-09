// Notifications: "Priya wants to join your ride", "Your ride leaves in 2 hours", ...
//
// Every notification:
//   1. is saved in the Notification table, so it shows on the notifications page,
//   2. is emailed, always (there's no off switch, so nobody misses a match),
//   3. is pushed to the iPhone app (the phone's Settings can mute it).
//
// In server actions, use `queueNotifications(...)`: it sends them right AFTER
// the page has responded, so a slow email server never makes a button slow.
import { after } from "next/server";
import type { NotificationType } from "@prisma/client";
import { prisma } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { sendPush } from "@/lib/push";
import { absoluteUrl } from "@/lib/site";

export type NewNotification = {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  url: string; // a path inside the app, e.g. "/pools/abc"
  // Optional. If a notification with this key was already sent, it's skipped.
  // Used by scheduled reminders so nobody gets the same reminder twice.
  dedupeKey?: string;
};

/** Saves and delivers notifications. Never throws: a failed email shouldn't break anything. */
export async function notify(items: NewNotification[]): Promise<number> {
  if (items.length === 0) return 0;
  try {
    const users = await prisma.user.findMany({
      where: { id: { in: [...new Set(items.map((i) => i.userId))] } },
      select: { id: true, email: true, firstName: true, status: true, emailNotifications: true },
    });
    const byId = new Map(users.map((u) => [u.id, u]));
    // Suspended and banned accounts don't get notifications.
    const allowed = items.filter((i) => {
      const status = byId.get(i.userId)?.status;
      return status === "ACTIVE" || status === "FLAGGED";
    });

    // skipDuplicates: rows whose dedupeKey already exists are silently skipped
    // (and not returned), which is what stops repeat reminders.
    const created = await prisma.notification.createManyAndReturn({
      data: allowed.map((i) => ({ ...i, dedupeKey: i.dedupeKey ?? null })),
      skipDuplicates: true,
    });

    for (const n of created) {
      const user = byId.get(n.userId)!;
      try {
        await sendEmail({ to: user.email, ...notificationEmail(n, user.firstName) });
        await prisma.notification.update({ where: { id: n.id }, data: { emailedAt: new Date() } });
        const pushed = await sendPush(n.userId, { title: n.title, body: n.body, url: n.url });
        if (pushed > 0) await prisma.notification.update({ where: { id: n.id }, data: { pushedAt: new Date() } });
      } catch (error) {
        console.error("Couldn't deliver a notification:", (error as Error).message);
      }
    }
    return created.length;
  } catch (error) {
    console.error("notify() failed:", (error as Error).message);
    return 0;
  }
}

/** Sends notifications after the current request finishes (use in server actions). */
export function queueNotifications(build: NewNotification[] | (() => Promise<NewNotification[]>)) {
  after(async () => {
    try {
      await notify(typeof build === "function" ? await build() : build);
    } catch (error) {
      console.error("Queued notifications failed:", (error as Error).message);
    }
  });
}

/** The same notification for several pool members, skipping whoever caused it. */
export function forMembers(userIds: string[], exceptUserId: string | null, n: Omit<NewNotification, "userId">): NewNotification[] {
  return [...new Set(userIds)].filter((id) => id !== exceptUserId).map((userId) => ({ ...n, userId }));
}

/** Unread count for the bell in the header. */
export async function unreadCount(userId: string): Promise<number> {
  return prisma.notification.count({ where: { userId, readAt: null } });
}

// Escapes text for HTML emails, so a first name like "<b>" can't inject markup.
function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** The email button's words, from where it goes. */
function buttonLabel(url: string): string {
  if (url.startsWith("/report")) return "Rate their reliability";
  if (url.startsWith("/pools/")) return "Open your ride";
  if (url.startsWith("/messages/")) return "Open the group chat";
  if (url.startsWith("/trips")) return "See my trips";
  if (url.startsWith("/board")) return "Find a ride";
  return "Open OffCampus";
}

function notificationEmail(n: { title: string; body: string; url: string }, firstName: string | null) {
  const link = absoluteUrl(n.url);
  const button = buttonLabel(n.url);
  // A blank line in the body starts a new paragraph.
  const paragraphs = n.body
    .split("\n\n")
    .map((p) => `<p style="margin:0 0 12px">${escapeHtml(p)}</p>`)
    .join("");
  const settings = absoluteUrl("/profile#notifications");
  const hi = firstName ? `Hi ${firstName},` : "Hi,";
  return {
    subject: n.title,
    text: `${hi}\n\n${n.title}\n${n.body}\n\n${button}: ${link}\n\nTurn off these emails: ${settings}`,
    html: `
      <div style="font-family:-apple-system,Segoe UI,sans-serif;max-width:420px;margin:auto;padding:24px">
        <p style="color:#64748b;margin:0 0 8px">${escapeHtml(hi)}</p>
        <h2 style="margin:0 0 8px;font-size:18px">${escapeHtml(n.title)}</h2>
        ${paragraphs}
        <p style="margin-top:20px"><a href="${link}" style="background:#8C1515;color:#fff;padding:10px 18px;border-radius:10px;text-decoration:none;font-weight:600">${button}</a></p>
        <p style="color:#94a3b8;font-size:12px;margin-top:24px">
          You get these because you use OffCampus. <a href="${settings}" style="color:#94a3b8">Turn off ride emails</a>.
        </p>
      </div>`,
  };
}
