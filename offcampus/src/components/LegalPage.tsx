// Shared wrapper for the Terms / Privacy / Guidelines placeholder pages.
export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <article className="space-y-4 pt-4 text-sm leading-relaxed text-stone-700 [&_h2]:mt-6 [&_h2]:text-base [&_h2]:font-semibold [&_h2]:text-stone-900 [&_li]:ml-5 [&_li]:list-disc">
      <h1 className="text-2xl font-bold text-stone-900">{title}</h1>
      <p className="rounded-xl bg-amber-50 p-3 text-amber-800">
        <strong>Placeholder:</strong> this is a draft, not legal advice. Have a lawyer review it before public launch.
      </p>
      {children}
    </article>
  );
}
