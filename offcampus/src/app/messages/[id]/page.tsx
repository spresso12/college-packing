// One ride's group chat, full screen, like a texting app.
// Top: back to Messages, who's in it, when you leave, and a "Ride" button for
// the details (meeting spot, paying). Bottom: the message box.
// Only riders approved into this ride can open it.
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireProfile } from "@/lib/session";
import { approvedMembers, poolInclude } from "@/lib/pools";
import { blockedUserIds, routeLabel } from "@/lib/trips";
import { formatDayLabel, formatTime } from "@/lib/time";
import { chatStartOf, listMessages, markChatRead, MAX_MESSAGE_LENGTH } from "@/lib/chat";
import { meetOpensAt } from "@/lib/meetup";
import { Avatar } from "@/components/Avatar";
import { Ico } from "@/components/icons";
import { PoolChat } from "@/app/pools/[id]/PoolChat";

export const metadata = { title: "Chat · OffCampus" };

export default async function ChatPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireProfile();
  const { id } = await params;
  const tz = user.school.timezone;

  const pool = await prisma.pool.findFirst({ where: { id, schoolId: user.schoolId }, include: poolInclude });
  if (!pool) notFound();
  // Not in this ride (yet)? Show the ride instead, where you can ask to join.
  const me = pool.members.find((m) => m.userId === user.id && m.status === "APPROVED");
  if (!me) redirect(`/pools/${pool.id}`);
  const members = approvedMembers(pool);
  const blocked = await blockedUserIds(user.id);
  if (members.some((m) => blocked.includes(m.userId))) notFound();

  // Only from when I got in: earlier messages were the group's before I joined.
  const messages = await listMessages(pool.id, chatStartOf(me));
  await markChatRead(pool.id, user.id); // you're reading it now

  const { from, to } = routeLabel(pool.direction, pool.placeName, user.school.shortName);
  const leaveAt = pool.pickupTime ?? pool.windowStart;
  const others = members.filter((m) => m.userId !== user.id);
  const names = others.map((m) => m.user.firstName ?? "A rider").join(", ") || "Just you so far";
  const isLive = pool.status === "OPEN" || pool.status === "FULL" || pool.status === "BOOKED";

  return (
    // Covers the page under the site header (and the bottom tabs), so the
    // message box sits at the bottom of the screen like in a texting app.
    <div className="fixed inset-x-0 top-[calc(3.5rem+env(safe-area-inset-top))] bottom-0 z-20 flex flex-col bg-paper">
      <div className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-md items-center gap-2 py-2 pr-3 pl-1">
          <Link href="/messages" aria-label="Back to messages" className="p-2 text-brand-600">
            <Ico as={ChevronLeft} className="size-6" />
          </Link>
          <div className="flex shrink-0 -space-x-3">
            {others.slice(0, 2).map((m) => (
              <Avatar key={m.userId} src={m.user.image} name={m.user.firstName} size={36} ring />
            ))}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate font-bold text-stone-900">
              {from} → {to}
            </p>
            <p className="truncate text-sm text-stone-600">
              {formatDayLabel(leaveAt, tz)} · {formatTime(leaveAt, tz)} · {names}
            </p>
          </div>
          <Link
            href={`/pools/${pool.id}`}
            className="shrink-0 rounded-full border border-stone-300 px-3 py-1 text-sm font-semibold text-stone-800"
          >
            Ride
          </Link>
        </div>
      </div>

      <PoolChat
        poolId={pool.id}
        meId={user.id}
        initialMessages={messages}
        timeZone={tz}
        canSend={isLive}
        maxLength={MAX_MESSAGE_LENGTH}
        pinned={pool.pickupSpot ? `Meet at ${pool.pickupSpot}` : null}
        showQuickReplies={isLive && Date.now() >= meetOpensAt(pool).getTime()}
      />
    </div>
  );
}
