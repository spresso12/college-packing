"use server";
// Notification settings: email on/off, and web push subscriptions per device.
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireProfile } from "@/lib/session";
import { notify } from "@/lib/notify";
import { HOUR, isRateLimited } from "@/lib/rate-limit";

export async function setEmailNotifications(formData: FormData) {
  const user = await requireProfile();
  await prisma.user.update({ where: { id: user.id }, data: { emailNotifications: formData.get("on") === "true" } });
  revalidatePath("/profile");
}

type BrowserSubscription = { endpoint: string; keys: { p256dh: string; auth: string } };

/** Saves this device's push subscription (sent by PushToggle in the browser). */
export async function savePushSubscription(sub: BrowserSubscription): Promise<{ ok: boolean }> {
  const user = await requireProfile();
  // Check the shape: this comes from the browser, so don't trust it blindly.
  const valid =
    typeof sub?.endpoint === "string" &&
    sub.endpoint.startsWith("https://") &&
    sub.endpoint.length < 1000 &&
    typeof sub.keys?.p256dh === "string" &&
    typeof sub.keys?.auth === "string" &&
    sub.keys.p256dh.length < 200 &&
    sub.keys.auth.length < 100;
  if (!valid) return { ok: false };

  const count = await prisma.pushSubscription.count({ where: { userId: user.id } });
  if (count >= 10) return { ok: false }; // 10 devices is plenty
  // The same device could have been used by another account before: it now belongs to this one.
  await prisma.pushSubscription.upsert({
    where: { endpoint: sub.endpoint },
    update: { userId: user.id, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
    create: { userId: user.id, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
  });
  return { ok: true };
}

export async function removePushSubscription(endpoint: string): Promise<void> {
  const user = await requireProfile();
  await prisma.pushSubscription.deleteMany({ where: { userId: user.id, endpoint: String(endpoint) } });
}

/** "Send me a test notification", to check email/push are working. */
export async function sendTestNotification() {
  const user = await requireProfile();
  if (await isRateLimited(`test-notification:${user.id}`, 3, HOUR)) return;
  await notify([
    {
      userId: user.id,
      type: "POOL_UPDATED",
      title: "Test notification 👋",
      body: "Notifications are working. You'll hear about matches, join requests and ride reminders.",
      url: "/notifications",
    },
  ]);
  revalidatePath("/", "layout");
}
