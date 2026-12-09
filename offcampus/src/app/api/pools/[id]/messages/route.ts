// GET  /api/pools/<id>/messages?after=<ISO time>  ->  { messages: [...] }
// POST /api/pools/<id>/messages  { "body": "hi!" } ->  { message: {...} }
//
// The chat box polls GET every few seconds for new messages. Simple, and it
// works on Vercel without a websocket server. Only approved pool members get in.
import { NextResponse } from "next/server";
import { getCurrentUser, isProfileComplete } from "@/lib/session";
import { chatNotifications, chatStartFor, listMessages, markChatRead, sendMessage } from "@/lib/chat";
import { queueNotifications } from "@/lib/notify";
import { prisma } from "@/lib/db";

type Ctx = { params: Promise<{ id: string }> };

async function memberOrError(poolId: string) {
  const user = await getCurrentUser();
  if (!user || !isProfileComplete(user)) return { error: NextResponse.json({ error: "Sign in first." }, { status: 401 }) };
  if (user.status === "SUSPENDED" || user.status === "BANNED") {
    return { error: NextResponse.json({ error: "Your account can't use chat." }, { status: 403 }) };
  }
  const since = await chatStartFor(poolId, user.id, user.schoolId);
  if (!since) {
    return { error: NextResponse.json({ error: "Only riders in this pool can see the chat." }, { status: 403 }) };
  }
  return { user, since };
}

export async function GET(request: Request, { params }: Ctx) {
  const { id } = await params;
  const check = await memberOrError(id);
  if (check.error) return check.error;

  const afterParam = new URL(request.url).searchParams.get("after");
  const after = afterParam ? new Date(afterParam) : undefined;
  if (after && Number.isNaN(after.getTime())) return NextResponse.json({ error: "Bad time." }, { status: 400 });

  // The chat is open on their screen: it's all read now (for the Messages tab).
  await markChatRead(id, check.user.id);
  return NextResponse.json({ messages: await listMessages(id, check.since, after) });
}

export async function POST(request: Request, { params }: Ctx) {
  const { id } = await params;
  const check = await memberOrError(id);
  if (check.error) return check.error;
  // A finished or cancelled ride's chat is read-only.
  const pool = await prisma.pool.findUnique({ where: { id }, select: { status: true } });
  if (!pool || !["OPEN", "FULL", "BOOKED"].includes(pool.status)) {
    return NextResponse.json({ error: "This ride is over, so its chat is read-only." }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as { body?: unknown };
  const result = await sendMessage(id, check.user.id, typeof body.body === "string" ? body.body : "");
  if ("error" in result) return NextResponse.json(result, { status: 400 });
  // Email (and push) the other riders, after this response is sent.
  queueNotifications(() => chatNotifications(id, check.user.id, result.body));
  return NextResponse.json({ message: result });
}
