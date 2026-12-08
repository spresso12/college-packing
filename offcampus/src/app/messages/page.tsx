// The "Messages" tab: every ride chat you're in, in one place, newest first.
// Tap one to open that chat, full screen (/messages/<ride id>).
// Shows upcoming rides and ones that finished in the last week (to settle up).
import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { requireProfile } from "@/lib/session";
import { inboxFor, previewOf } from "@/lib/chat";
import { routeLabel } from "@/lib/trips";
import { formatDayLabel, formatTime } from "@/lib/time";
import { Avatar } from "@/components/Avatar";
import { HeroIcon } from "@/components/icons";
import { SwipeToDelete } from "./SwipeToDelete";

export const metadata = { title: "Messages · OffCampus" };

export default async function MessagesPage() {
  const user = await requireProfile();
  const tz = user.school.timezone;
  const chats = await inboxFor(user.id);

  return (
    <div className="space-y-4 pt-4">
      <div>
        <h1 className="text-2xl font-bold text-stone-900">Messages</h1>
        <p className="text-stone-600">Group chats for your rides. Each ride has its own. Swipe left on one to delete it.</p>
      </div>

      {chats.length === 0 ? (
        <div className="card space-y-3 py-8 text-center">
          <HeroIcon as={MessageCircle} className="text-stone-600" />
          <p className="font-semibold text-stone-900">No ride chats yet</p>
          <p className="text-stone-600">When you match with someone, your group chat shows up here.</p>
          <Link href="/board" className="btn-primary">Find a ride</Link>
        </div>
      ) : (
        <ul className="card divide-y divide-stone-100 overflow-hidden p-0">
          {chats.map(({ pool, last, unread }) => {
            const { from, to } = routeLabel(pool.direction, pool.placeName, user.school.shortName);
            const others = pool.members.filter((m) => m.userId !== user.id);
            const leaveAt = pool.pickupTime ?? pool.windowStart;
            const preview = previewOf(last, user.id);
            return (
              <li key={pool.id}>
                <SwipeToDelete poolId={pool.id}>
                <Link href={`/messages/${pool.id}`} draggable={false} className="flex items-center gap-3 px-4 py-3.5 hover:bg-stone-50">
                  <div className="flex shrink-0 -space-x-3">
                    {others.slice(0, 2).map((m) => (
                      <Avatar key={m.userId} src={m.user.image} name={m.user.firstName} size={40} ring />
                    ))}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold text-stone-900">
                      {from} → {to}
                    </p>
                    <p className="text-sm text-stone-600">
                      {formatDayLabel(leaveAt, tz)} · {formatTime(leaveAt, tz)}
                      {pool.status === "COMPLETED" && " · Done"}
                    </p>
                    <p className={`truncate ${unread > 0 ? "font-semibold text-stone-900" : "text-stone-600"}`}>{preview}</p>
                  </div>
                  {unread > 0 && (
                    <span className="flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-brand-600 px-2 text-sm font-bold text-white">
                      {unread > 99 ? "99+" : unread}
                      <span className="sr-only"> unread</span>
                    </span>
                  )}
                </Link>
                </SwipeToDelete>
              </li>
            );
          })}
        </ul>
      )}
      {chats.length > 0 && (
        <p className="hint">Deleting a chat only removes it from your list. You stay in the ride, and it comes back if someone sends a new message.</p>
      )}
    </div>
  );
}
