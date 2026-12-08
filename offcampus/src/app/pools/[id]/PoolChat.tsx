"use client";

// A ride's group chat, full screen (the /messages/<ride id> page): messages
// fill the screen and the message box stays at the bottom. Checks for new
// messages every few seconds while it's open and visible (no websockets needed).
import { useEffect, useRef, useState } from "react";
import type { ChatMessage } from "@/lib/chat";
import { Pin } from "lucide-react";
import { Ico } from "@/components/icons";

const POLL_MS = 4000;

// One-tap messages for ride day, so riders can coordinate at the meeting
// spot without typing (and without swapping phone numbers).
const QUICK_REPLIES = [
  "On my way",
  "Running 5 min late, sorry!",
  "I'm here. Where are you?",
  "Can't find you. What are you wearing?",
];

type Props = {
  poolId: string;
  meId: string;
  initialMessages: ChatMessage[];
  timeZone: string;
  canSend: boolean; // false once the pool is over
  maxLength: number;
  pinned?: string | null; // the meeting spot, kept at the top of the chat
  showQuickReplies?: boolean; // on ride day
};

export function PoolChat({ poolId, meId, initialMessages, timeZone, canSend, maxLength, pinned, showQuickReplies }: Props) {
  const [messages, setMessages] = useState(initialMessages);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  // The newest message time we have, so we only ask for newer ones.
  const latest = useRef(initialMessages.at(-1)?.createdAt);

  function addMessages(incoming: ChatMessage[]) {
    if (incoming.length === 0) return;
    setMessages((prev) => {
      const seen = new Set(prev.map((m) => m.id));
      const merged = [...prev, ...incoming.filter((m) => !seen.has(m.id))];
      latest.current = merged.at(-1)?.createdAt;
      return merged;
    });
  }

  // After an action on this page (e.g. "Approve"), the server sends a fresh
  // list. React keeps our state, so merge the new messages in.
  useEffect(() => {
    addMessages(initialMessages);
  }, [initialMessages]);

  // Poll for new messages.
  useEffect(() => {
    let stopped = false;
    async function poll() {
      if (document.hidden) return; // don't poll in a background tab
      const qs = latest.current ? `?after=${encodeURIComponent(latest.current)}` : "";
      const res = await fetch(`/api/pools/${poolId}/messages${qs}`).catch(() => null);
      if (!stopped && res?.ok) addMessages(((await res.json()) as { messages: ChatMessage[] }).messages);
    }
    const timer = setInterval(poll, POLL_MS);
    document.addEventListener("visibilitychange", poll);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [poolId]);

  // Keep the newest message in view.
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages.length]);

  /** Sends a message. Returns true if it worked. */
  async function sendText(text: string): Promise<boolean> {
    if (!text.trim() || sending) return false;
    setSending(true);
    setError(null);
    const res = await fetch(`/api/pools/${poolId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: text }),
    }).catch(() => null);
    setSending(false);
    if (!res) {
      setError("Couldn't send. Check your connection.");
      return false;
    }
    const data = (await res.json()) as { message?: ChatMessage; error?: string };
    if (!res.ok || !data.message) {
      setError(data.error ?? "Couldn't send.");
      return false;
    }
    addMessages([data.message]);
    return true;
  }

  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (await sendText(draft)) setDraft("");
  }

  const time = (iso: string) =>
    new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" }).format(new Date(iso));

  // The meeting spot is pinned above, so older "Meeting spot: …" notes are
  // hidden. (Notes like "Maya set the meeting spot … at 6:30" still show.)
  const shown = messages.filter((m) => !(m.kind === "SYSTEM" && /^\W*Meeting spot:/.test(m.body)));
  // Older app notes had emoji in them; show them as plain text.
  const plain = (s: string) => s.replace(/\p{Extended_Pictographic}\uFE0F?/gu, "").replace(/\s{2,}/g, " ").trim();

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {pinned && (
        <p className="mx-auto mt-2 w-[calc(100%-1.5rem)] max-w-[26.5rem] rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-900">
          <Ico as={Pin} className="mr-1" />
          {pinned}
        </p>
      )}

      {/* The messages: scrolls by itself, newest at the bottom. */}
      <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto" aria-live="polite">
        <div className="mx-auto max-w-md space-y-2 px-3 py-3">
          {shown.length === 0 && <p className="py-8 text-center text-stone-600">No messages yet. Say hi!</p>}
          {shown.map((m) =>
            m.kind === "SYSTEM" ? (
              <p key={m.id} className="px-4 text-center text-sm text-stone-600">
                {plain(m.body)} · {time(m.createdAt)}
              </p>
            ) : (
              <div key={m.id} className={`flex ${m.senderId === meId ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[80%] rounded-2xl px-3 py-2 ${
                    m.senderId === meId ? "bg-brand-600 text-white" : "border border-stone-200 bg-white text-stone-900"
                  }`}
                >
                  {m.senderId !== meId && <p className="text-sm font-semibold text-stone-600">{m.senderName}</p>}
                  <p className="break-words whitespace-pre-wrap">{m.body}</p>
                  <p className={`mt-0.5 text-right text-sm ${m.senderId === meId ? "text-brand-100" : "text-stone-600"}`}>
                    {m.senderId !== meId && (
                      <a href={`/report?message=${m.id}`} className="mr-2 underline">
                        Report
                      </a>
                    )}
                    {time(m.createdAt)}
                  </p>
                </div>
              </div>
            ),
          )}
        </div>
      </div>

      {/* The message box, at the bottom of the screen (above the iPhone's home bar). */}
      <div className="border-t border-stone-200 bg-white pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-md space-y-2 px-3 pt-2">
          {canSend && showQuickReplies && (
            <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1">
              {QUICK_REPLIES.map((text) => (
                <button
                  key={text}
                  type="button"
                  disabled={sending}
                  onClick={() => sendText(text)}
                  className="shrink-0 rounded-full border border-stone-300 px-3 py-1 text-sm whitespace-nowrap text-stone-700 hover:bg-stone-50"
                >
                  {text}
                </button>
              ))}
            </div>
          )}
          {canSend ? (
            <form onSubmit={send} className="flex gap-2">
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={maxLength}
                placeholder="Message"
                className="input flex-1 py-2"
                aria-label="Message"
              />
              <button type="submit" disabled={sending || !draft.trim()} className="btn-primary px-4 py-2">
                Send
              </button>
            </form>
          ) : (
            <p className="py-2 text-center text-sm text-stone-600">Ride over. Chat is read-only.</p>
          )}
          {error && <p className="text-sm text-red-600">{error}</p>}
        </div>
      </div>
    </div>
  );
}
