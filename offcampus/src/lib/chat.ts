// Pool group chat: only approved members of a pool can read or write.
import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/db";
import type { NewNotification } from "@/lib/notify";

type Db = PrismaClient | Prisma.TransactionClient;

export const MAX_MESSAGE_LENGTH = 500;
// Anti-spam: at most this many messages per person per pool per minute.
export const MESSAGES_PER_MINUTE = 15;

/** What the browser receives for each message (no emails, no photos). */
export type ChatMessage = {
  id: string;
  body: string;
  kind: "USER" | "SYSTEM";
  senderId: string;
  senderName: string;
  createdAt: string; // ISO time
};

const messageSelect = {
  id: true,
  body: true,
  kind: true,
  senderId: true,
  createdAt: true,
  sender: { select: { firstName: true } },
} satisfies Prisma.MessageSelect;

function toChatMessage(m: Prisma.MessageGetPayload<{ select: typeof messageSelect }>): ChatMessage {
  return {
    id: m.id,
    body: m.body,
    kind: m.kind,
    senderId: m.senderId,
    senderName: m.sender.firstName ?? "Someone",
    createdAt: m.createdAt.toISOString(),
  };
}

/**
 * Where a rider's chat starts: when they were accepted (or joined, for older
 * rides). Someone who joins later doesn't see what the group said before.
 */
export function chatStartOf(member: { approvedAt: Date | null; joinedAt: Date }): Date {
  return member.approvedAt ?? member.joinedAt;
}

/** The time this member's chat starts, or null if they aren't an approved member. */
export async function chatStartFor(poolId: string, userId: string, schoolId: string): Promise<Date | null> {
  const member = await prisma.poolMember.findFirst({
    where: { poolId, userId, status: "APPROVED", pool: { schoolId } },
    select: { approvedAt: true, joinedAt: true },
  });
  return member ? chatStartOf(member) : null;
}

/**
 * Messages in a pool, oldest first, from `since` (when this rider got in).
 * `after` = only newer than this time (for polling).
 */
export async function listMessages(poolId: string, since: Date, after?: Date): Promise<ChatMessage[]> {
  const from = after && after > since ? after : since;
  const rows = await prisma.message.findMany({
    // gt after a poll time; gte for the start, so "X joined the pool" shows.
    where: { poolId, createdAt: after && after > since ? { gt: from } : { gte: from } },
    select: messageSelect,
    orderBy: { createdAt: "asc" },
    take: after ? 100 : undefined,
  });
  // On first load, show only the latest 200.
  return rows.slice(-200).map(toChatMessage);
}

/** Saves a message typed by a member. Returns an error string if it can't be sent. */
export async function sendMessage(poolId: string, senderId: string, rawBody: string): Promise<ChatMessage | { error: string }> {
  const body = rawBody.trim();
  if (!body) return { error: "Type a message first." };
  if (body.length > MAX_MESSAGE_LENGTH) return { error: `Messages can be up to ${MAX_MESSAGE_LENGTH} characters.` };

  const recent = await prisma.message.count({
    where: { poolId, senderId, kind: "USER", createdAt: { gt: new Date(Date.now() - 60_000) } },
  });
  if (recent >= MESSAGES_PER_MINUTE) return { error: "You're sending messages too fast. Wait a minute." };

  const m = await prisma.message.create({ data: { poolId, senderId, body }, select: messageSelect });
  return toChatMessage(m);
}

/** At most one chat email per person, per pool, in this many minutes. */
export const CHAT_EMAIL_EVERY_MINUTES = 5;

/**
 * Tells the pool's other riders (email, push, the bell) that someone wrote in the chat.
 * A busy chat doesn't flood inboxes: each rider gets at most one chat
 * notification per pool every CHAT_EMAIL_EVERY_MINUTES (the dedupeKey).
 */
export async function chatNotifications(poolId: string, senderId: string, body: string): Promise<NewNotification[]> {
  const pool = await prisma.pool.findUnique({
    where: { id: poolId },
    select: {
      placeName: true,
      members: { where: { status: "APPROVED", userId: { not: senderId } }, select: { userId: true } },
    },
  });
  if (!pool) return [];
  const sender = await prisma.user.findUnique({ where: { id: senderId }, select: { firstName: true } });
  const name = sender?.firstName ?? "A rider";
  const preview = body.length > 140 ? `${body.slice(0, 137)}…` : body;
  const bucket = Math.floor(Date.now() / (CHAT_EMAIL_EVERY_MINUTES * 60_000));
  return pool.members.map((m) => ({
    userId: m.userId,
    type: "CHAT_MESSAGE" as const,
    title: `New message from ${name} · ride to ${pool.placeName}`,
    body: `"${preview}"`,
    url: `/messages/${poolId}`,
    dedupeKey: `chat:${poolId}:${m.userId}:${bucket}`,
  }));
}

/** An automatic message such as "Priya joined the pool". `actorId` is who caused it. */
export async function postSystemMessage(db: Db, poolId: string, actorId: string, body: string) {
  await db.message.create({ data: { poolId, senderId: actorId, body, kind: "SYSTEM" } });
}

// ─────────────────────────── Messages tab (inbox) ───────────────────────────

/** Rides whose chat still matters: upcoming ones, and ones finished in the last week (paying back). */
const INBOX_DAYS = 7;

/** The rider had the chat open: everything up to now counts as read. */
export async function markChatRead(poolId: string, userId: string) {
  await prisma.poolMember.updateMany({ where: { poolId, userId, status: "APPROVED" }, data: { chatReadAt: new Date() } });
}

/** My ride chats, newest activity first, with the last message and how many I haven't read. */
export async function inboxFor(userId: string) {
  const since = new Date(Date.now() - INBOX_DAYS * 24 * 3600_000);
  const memberships = await prisma.poolMember.findMany({
    where: {
      userId,
      status: "APPROVED",
      pool: { OR: [{ status: { in: ["OPEN", "FULL", "BOOKED"] } }, { status: "COMPLETED", completedAt: { gte: since } }] },
    },
    select: {
      chatReadAt: true,
      chatHiddenAt: true,
      joinedAt: true,
      approvedAt: true,
      pool: {
        select: {
          id: true,
          status: true,
          direction: true,
          placeName: true,
          windowStart: true,
          pickupTime: true,
          hotspot: { select: { category: true } },
          members: { where: { status: "APPROVED" }, select: { userId: true, user: { select: { firstName: true, image: true } } } },
        },
      },
    },
    take: 50,
  });

  const rows = await Promise.all(
    memberships.map(async (m) => {
      const start = chatStartOf(m);
      const readSince = m.chatReadAt && m.chatReadAt > start ? m.chatReadAt : start;
      const [last, unread] = await Promise.all([
        prisma.message.findFirst({ where: { poolId: m.pool.id, createdAt: { gte: start } }, orderBy: { createdAt: "desc" }, select: messageSelect }),
        prisma.message.count({ where: { poolId: m.pool.id, kind: "USER", senderId: { not: userId }, createdAt: { gt: readSince } } }),
      ]);
      // Deleted from my list (swipe)? It stays gone until someone sends a new message.
      const hidden = m.chatHiddenAt !== null && (!last || last.createdAt <= m.chatHiddenAt);
      return { pool: m.pool, last: last ? toChatMessage(last) : null, unread, hidden, activity: (last?.createdAt ?? start).getTime() };
    }),
  );
  return rows.filter((r) => !r.hidden).sort((a, b) => b.activity - a.activity);
}

/** Unread messages across all my ride chats (the red number on the Messages tab). */
export async function unreadChatCount(userId: string): Promise<number> {
  return (await inboxFor(userId)).reduce((sum, r) => sum + r.unread, 0);
}

/** One chat's last message and how many I haven't read (the ride page's chat link). */
export async function chatSummary(poolId: string, userId: string) {
  const member = await prisma.poolMember.findFirst({
    where: { poolId, userId, status: "APPROVED" },
    select: { chatReadAt: true, joinedAt: true, approvedAt: true },
  });
  if (!member) return null;
  const start = chatStartOf(member);
  const readSince = member.chatReadAt && member.chatReadAt > start ? member.chatReadAt : start;
  const [last, unread] = await Promise.all([
    prisma.message.findFirst({ where: { poolId, createdAt: { gte: start } }, orderBy: { createdAt: "desc" }, select: messageSelect }),
    prisma.message.count({
      where: { poolId, kind: "USER", senderId: { not: userId }, createdAt: { gt: readSince } },
    }),
  ]);
  return { last: last ? toChatMessage(last) : null, unread };
}

/** A one-line preview: "Maya: see you there", "You: ok", or an app note as it is. */
export function previewOf(last: ChatMessage | null, meId: string): string {
  if (!last) return "No messages yet. Say hi!";
  if (last.kind === "SYSTEM") return last.body;
  return `${last.senderId === meId ? "You" : last.senderName}: ${last.body}`;
}
