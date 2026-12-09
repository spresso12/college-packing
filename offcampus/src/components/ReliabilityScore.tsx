// A person's reliability score, right after their name:
// "Maya · Reliability score: 98/100". Everyone starts at 100 and it can only
// go down. Before their first finished ride there's also a small "New rider" tag.
// It only drops when someone in their ride reviews them (never showed up, was
// late, didn't pay...; see lib/reliability.ts). Plain grey text, no color.
// `score` comes from shownScore() in lib/reliability.ts (null = new rider at 100).
export function ReliabilityScore({ score, className = "ml-1" }: { score: number | null; className?: string }) {
  return (
    <span className={`font-normal text-stone-600 tabular-nums ${className}`}>
      · Reliability score: {score === null ? "100" : score}/100
      {score === null && (
        <span className="ml-1.5 inline-block rounded-full bg-stone-200 px-1.5 py-0.5 text-xs font-medium whitespace-nowrap text-stone-700">New rider</span>
      )}
    </span>
  );
}
