import Link from "next/link";
import { after } from "next/server";
import { prisma } from "@/lib/db";
import { requireProfile } from "@/lib/session";
import { formatDayLabel, formatTime } from "@/lib/time";

export const metadata = { title: "Notifications · OffCampus" };

const ICONS: Record<string, string> = {
  MATCH_FOUND: "✨",
  JOIN_REQUEST: "🙋",
  JOIN_APPROVED: "🎉",
  POOL_UPDATED: "🚗",
  DEPARTURE_REMINDER: "⏰",
  WAITLIST_MATCH: "🔔",
  SAFE_RIDE_CHECKIN: "🌙",
  CHAT_MESSAGE: "💬",
};

// The in-app list of notifications (the 🔔 in the header).
export default async function NotificationsPage() {
  const user = await requireProfile();
  const tz = user.school.timezone;
  const notifications = await prisma.notification.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  // Mark them read after the page is shown, so new ones still look new this time.
  const unreadIds = notifications.filter((n) => !n.readAt).map((n) => n.id);
  if (unreadIds.length) {
    after(() => prisma.notification.updateMany({ where: { id: { in: unreadIds } }, data: { readAt: new Date() } }));
  }

  return (
    <div className="space-y-4 pt-4">
      <div className="flex items-end justify-between">
        <h1 className="text-2xl font-bold">Notifications</h1>
        <Link href="/profile#notifications" className="text-sm text-brand-600">Settings</Link>
      </div>

      {notifications.length === 0 ? (
        <div className="card space-y-2 py-8 text-center">
          <p className="text-3xl">🔔</p>
          <p className="font-semibold">Nothing yet</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {notifications.map((n) => (
            <li key={n.id}>
              <Link href={n.url} className={`card flex gap-3 text-sm ${n.readAt ? "" : "border-brand-300 bg-brand-50/50"}`}>
                <span className="text-xl leading-none" aria-hidden>{ICONS[n.type] ?? "🔔"}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{n.title}</span>
                  <span className="block text-stone-600">{n.body}</span>
                  <span className="mt-1 block text-xs text-stone-400">
                    {formatDayLabel(n.createdAt, tz)} {formatTime(n.createdAt, tz)}
                    {!n.readAt && <span className="ml-2 font-semibold text-brand-600">New</span>}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
