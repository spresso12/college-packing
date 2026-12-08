// The test inbox: every email the app "sent" while TEST_INBOX=1 (on your
// laptop only, see src/lib/test-inbox.ts). Doesn't exist on the live site.
import Link from "next/link";
import { notFound } from "next/navigation";
import { codeIn, readTestInbox, testInboxOn } from "@/lib/test-inbox";
import { AutoRefresh } from "./AutoRefresh";
import { emptyTestInbox } from "./actions";

export const metadata = { title: "Test inbox · OffCampus" };
export const dynamic = "force-dynamic";

export default async function TestInboxPage({ searchParams }: { searchParams: Promise<{ to?: string }> }) {
  if (!testInboxOn()) notFound();
  const { to } = await searchParams;
  const all = readTestInbox();
  const addresses = [...new Set(all.map((e) => e.to))];
  const shown = to ? all.filter((e) => e.to === to.toLowerCase()) : all;

  return (
    <div className="space-y-4 pt-4">
      <AutoRefresh />
      <div>
        <h1 className="text-2xl font-bold">Test inbox</h1>
        <p className="text-stone-600">
          A pretend email server on your laptop. Sign in as any made-up student (like{" "}
          <code>maya.test@stanford.edu</code>) and the code shows up here. Nothing is really sent.
        </p>
        <p className="mt-1 text-sm text-stone-600">
          To be two students at once, use a private window (or another browser) for the second one.
        </p>
      </div>

      {addresses.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <Link
            href="/test-inbox"
            className={`rounded-full px-3 py-1 text-sm font-semibold ${!to ? "bg-brand-700 text-white" : "bg-stone-100 text-stone-800"}`}
          >
            Everyone
          </Link>
          {addresses.map((a) => (
            <Link
              key={a}
              href={`/test-inbox?to=${encodeURIComponent(a)}`}
              className={`rounded-full px-3 py-1 text-sm font-semibold ${to === a ? "bg-brand-700 text-white" : "bg-stone-100 text-stone-800"}`}
            >
              {a}
            </Link>
          ))}
        </div>
      )}

      {shown.length === 0 ? (
        <p className="card text-center text-stone-600">No emails yet. Sign in with any @stanford.edu address to get one.</p>
      ) : (
        shown.map((e) => {
          const code = codeIn(e.subject);
          return (
            <article key={e.id} className="card space-y-2">
              <p className="text-sm text-stone-600">
                To <strong className="text-stone-900">{e.to}</strong> ·{" "}
                {new Date(e.sentAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit" })}
              </p>
              <p className="font-semibold text-stone-900">{e.subject}</p>
              {code && <p className="font-mono text-3xl font-bold tracking-[0.3em] text-stone-900">{code}</p>}
              <div className="space-y-1 text-sm whitespace-pre-wrap text-stone-700">
                {e.text.split("\n").map((line, i) =>
                  /^https?:\/\//.test(line.trim()) ? (
                    <a key={i} href={line.trim()} className="block break-all text-brand-600 underline">
                      {line.trim().startsWith("http://localhost") ? "Open this link (signs you in here)" : line.trim()}
                    </a>
                  ) : (
                    <p key={i}>{line}</p>
                  ),
                )}
              </div>
            </article>
          );
        })
      )}

      {all.length > 0 && (
        <form action={emptyTestInbox}>
          <button type="submit" className="btn-secondary w-full">Empty the inbox</button>
        </form>
      )}
    </div>
  );
}
