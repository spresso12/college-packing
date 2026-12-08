// A person's reliability score, right after their name: "Maya 98/100".
// 100 = always showed up; it drops with late cancels and no-shows
// (see lib/reliability.ts). Plain grey text, no color.
export function ReliabilityScore({ score, className = "ml-1" }: { score: number; className?: string }) {
  return (
    <span title="Reliability score" className={`font-normal text-stone-600 tabular-nums ${className}`}>
      {score}/100<span className="sr-only"> reliability</span>
    </span>
  );
}
