// Shared wrapper for the Terms / Privacy / Guidelines pages.
export function LegalPage({ title, updated, children }: { title: string; updated?: string; children: React.ReactNode }) {
  // A reminder for you while developing. Visitors to the live site don't see it.
  const showDraftNote = process.env.NODE_ENV !== "production";
  return (
    <article className="space-y-4 pt-4 text-sm leading-relaxed text-stone-700 [&_a]:text-brand-700 [&_a]:underline [&_h2]:mt-6 [&_h2]:text-base [&_h2]:font-semibold [&_h2]:text-stone-900 [&_li]:ml-5 [&_li]:list-disc">
      <div>
        <h1 className="text-2xl font-bold text-stone-900">{title}</h1>
        {updated && <p className="text-sm text-stone-600">Last updated {updated}</p>}
      </div>
      {showDraftNote && (
        <p className="rounded-xl bg-amber-50 p-3 text-amber-800">
          <strong>Draft (only shown in development):</strong> not legal advice. Have a lawyer review it before launch.
        </p>
      )}
      {children}
    </article>
  );
}
