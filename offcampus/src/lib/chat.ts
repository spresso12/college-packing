// Pool group chat: only approved members of a pool can read or write.
import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/db";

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

/** Is this user an approved member of this pool (at their school)? */
export async function isPoolMember(poolId: string, userId: string, schoolId: string): Promise<boolean> {
  const member = await prisma.poolMember.findFirst({
    where: { poolId, userId, status: "APPROVED", pool: { schoolId } },
    select: { id: true },
  });
  return Boolean(member);
}

/** Messages in a pool, oldest first. `after` = only newer than this time (for polling). */
export async function listMessages(poolId: string, after?: Date): Promise<ChatMessage[]> {
  const rows = await prisma.message.findMany({
    where: { poolId, ...(after ? { createdAt: { gt: after } } : {}) },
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

/** An automatic message such as "Priya joined the pool". `actorId` is who caused it. */
export async function postSystemMessage(db: Db, poolId: string, actorId: string, body: string) {
  await db.message.create({ data: { poolId, senderId: actorId, body, kind: "SYSTEM" } });
}
