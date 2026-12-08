// A person's reliability score, right after their name: "Maya 98/100", or
// "Maya · Reliability: New rider" before their first finished ride.
// It only drops when someone who rode with them reports a no-show or an unpaid
// share (see lib/reliability.ts). Plain grey text, no color.
// `score` comes from shownScore() in lib/reliability.ts (null = new rider).
export function ReliabilityScore({ score, className = "ml-1" }: { score: number | null; className?: string }) {
  if (score === null) {
    return <span className={`font-normal text-stone-600 ${className}`}>· Reliability: New rider</span>;
  }
  return (
    <span title="Reliability score" className={`font-normal text-stone-600 tabular-nums ${className}`}>
      {score}/100<span className="sr-only"> reliability</span>
    </span>
  );
}
