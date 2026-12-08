"use client";

// Group chat for a pool. Checks for new messages every few seconds while the
// page is open and visible (no websockets needed).
import { useEffect, useRef, useState } from "react";
import type { ChatMessage } from "@/lib/chat";

const POLL_MS = 4000;

type Props = {
  poolId: string;
  meId: string;
  initialMessages: ChatMessage[];
  timeZone: string;
  canSend: boolean; // false once the pool is over
  maxLength: number;
};

export function PoolChat({ poolId, meId, initialMessages, timeZone, canSend, maxLength }: Props) {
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

  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (!draft.trim() || sending) return;
    setSending(true);
    setError(null);
    const res = await fetch(`/api/pools/${poolId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: draft }),
    }).catch(() => null);
    setSending(false);
    if (!res) return setError("Couldn't send. Check your connection.");
    const data = (await res.json()) as { message?: ChatMessage; error?: string };
    if (!res.ok || !data.message) return setError(data.error ?? "Couldn't send.");
    addMessages([data.message]);
    setDraft("");
  }

  const time = (iso: string) =>
    new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" }).format(new Date(iso));

  return (
    <section className="card space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Group chat</h2>
        <span className="text-xs text-slate-400">🔒 Riders in this pool only</span>
      </div>

      <div ref={listRef} className="max-h-80 space-y-2 overflow-y-auto pr-1" aria-live="polite">
        {messages.length === 0 && (
          <p className="py-4 text-center text-sm text-slate-500">Say hi and sort out the details here 👋</p>
        )}
        {messages.map((m) =>
          m.kind === "SYSTEM" ? (
            <p key={m.id} className="text-center text-xs text-slate-500">
              {m.body} · {time(m.createdAt)}
            </p>
          ) : (
            <div key={m.id} className={`flex ${m.senderId === meId ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${
                  m.senderId === meId ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-900"
                }`}
              >
                {m.senderId !== meId && <p className="text-xs font-semibold text-slate-600">{m.senderName}</p>}
                <p className="break-words whitespace-pre-wrap">{m.body}</p>
                <p className={`mt-0.5 text-right text-[10px] ${m.senderId === meId ? "text-indigo-200" : "text-slate-400"}`}>
                  {m.senderId !== meId && (
                    <a href={`/report?message=${m.id}`} className="mr-2 underline">Report</a>
                  )}
                  {time(m.createdAt)}
                </p>
              </div>
            </div>
          ),
        )}
      </div>

      {canSend ? (
        <form onSubmit={send} className="flex gap-2">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={maxLength}
            placeholder="Message the pool…"
            className="input flex-1 py-2"
            aria-label="Message"
          />
          <button type="submit" disabled={sending || !draft.trim()} className="btn-primary px-4 py-2">
            Send
          </button>
        </form>
      ) : (
        <p className="text-center text-xs text-slate-500">This pool is over, so the chat is read-only.</p>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
      <p className="hint">Be kind. Don&apos;t share your room number. Tap &ldquo;Report&rdquo; on any message that crosses a line.</p>
    </section>
  );
}
