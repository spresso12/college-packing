// Push notifications: alerts that pop up on a student's phone or laptop, even
// when OffCampus isn't open. Two kinds:
//   1. Web push (browsers, and the website added to an iPhone home screen):
//      the free, standard Web Push protocol. Setup: run
//      `npx web-push generate-vapid-keys` once and put the two keys in .env as
//      NEXT_PUBLIC_VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY.
//   2. The iPhone app: through Apple's push service, see src/lib/apns.ts.
// Without the keys, that kind is simply off and students get email + in-app
// notifications.
import webpush from "web-push";
import { prisma } from "@/lib/db";
import { apnsEnabled, sendToPhone } from "@/lib/apns";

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
 * Sends a push to every device the student turned push on for (browsers and
 * iPhone app). Returns how many devices it reached. Dead ones (the student
 * deleted the app or turned notifications off) are forgotten.
 */
export async function sendPush(userId: string, payload: PushPayload): Promise<number> {
  const [web, app] = await Promise.all([sendWebPush(userId, payload), sendAppPush(userId, payload)]);
  return web + app;
}

async function sendWebPush(userId: string, payload: PushPayload): Promise<number> {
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

async function sendAppPush(userId: string, payload: PushPayload): Promise<number> {
  if (!apnsEnabled()) return 0;
  const phones = await prisma.appPushToken.findMany({ where: { userId } });
  const results = await Promise.all(phones.map((p) => sendToPhone(p.token, p.sandbox, payload)));
  const gone = phones.filter((_, i) => results[i] === "gone").map((p) => p.id);
  if (gone.length) await prisma.appPushToken.deleteMany({ where: { id: { in: gone } } });
  return results.filter((r) => r === "sent").length;
}
