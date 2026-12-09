import Link from "next/link";
import { after } from "next/server";
import { prisma } from "@/lib/db";
import { requireProfile } from "@/lib/session";
import { formatDayLabel, formatTime } from "@/lib/time";
import { AlarmClock, Bell, Car, CircleCheck, MessageCircle, Moon, Sparkles, UserPlus, type LucideIcon } from "lucide-react";
import { Ico, HeroIcon } from "@/components/icons";

export const metadata = { title: "Notifications · OffCampus" };

const ICONS: Record<string, LucideIcon> = {
  MATCH_FOUND: Sparkles,
  JOIN_REQUEST: UserPlus,
  JOIN_APPROVED: CircleCheck,
  POOL_UPDATED: Car,
  DEPARTURE_REMINDER: AlarmClock,
  WAITLIST_MATCH: Bell,
  SAFE_RIDE_CHECKIN: Moon,
  CHAT_MESSAGE: MessageCircle,
};

// The in-app list of notifications (the bell in the header).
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
          <HeroIcon as={Bell} className="text-stone-600" />
          <p className="font-semibold">Nothing yet</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {notifications.map((n) => (
            <li key={n.id}>
              <Link href={n.url} className={`card flex gap-3 text-sm ${n.readAt ? "" : "border-brand-300 bg-brand-50/50"}`}>
                <span className="text-brand-600"><Ico as={ICONS[n.type] ?? Bell} className="size-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{n.title}</span>
                  <span className="block whitespace-pre-line text-stone-600">{n.body}</span>
                  <span className="mt-1 block text-sm text-stone-600">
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
