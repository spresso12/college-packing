// Web push: notifications that pop up on a student's phone or laptop, even
// when OffCampus isn't open. Uses the free, standard Web Push protocol (no
// Apple/Google accounts needed).
//
// Setup: run `npx web-push generate-vapid-keys` once and put the two keys in
// .env as NEXT_PUBLIC_VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY. Without them,
// push is simply turned off and students get email + in-app notifications.
//
// iPhone note: push only works after the student adds OffCampus to their
// home screen (Share → Add to Home Screen), on iOS 16.4 or newer.
import webpush from "web-push";
import { prisma } from "@/lib/db";

export function pushEnabled(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

let configured = false;
function configure() {
  if (configured) return;
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT ?? "mailto:admin@offcampus.invalid",
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!,
  );
  configured = true;
}

export type PushPayload = { title: string; body: string; url: string };

/**
 * Sends a push to every device the student turned push on for.
 * Returns how many devices it reached. Dead subscriptions (the student
 * uninstalled the app or revoked permission) are deleted.
 */
export async function sendPush(userId: string, payload: PushPayload): Promise<number> {
  if (!pushEnabled()) return 0;
  configure();

  const subscriptions = await prisma.pushSubscription.findMany({ where: { userId } });
  let sent = 0;
  for (const sub of subscriptions) {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        JSON.stringify(payload),
        { TTL: 6 * 3600 }, // give up if the device is offline for 6 hours
      );
      sent++;
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) {
        await prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => {});
      } else {
        console.error(`Push failed (HTTP ${status ?? "?"})`);
      }
    }
  }
  return sent;
}
