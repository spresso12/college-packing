// A person's reliability score, right after their name:
// "Maya · Reliability score: 98/100", or "Maya · Reliability score: New rider"
// before their first finished ride.
// It only drops when someone who rode with them reports a problem (late,
// no-show, didn't pay; see lib/reliability.ts). Plain grey text, no color.
// `score` comes from shownScore() in lib/reliability.ts (null = new rider).
export function ReliabilityScore({ score, className = "ml-1" }: { score: number | null; className?: string }) {
  return (
    <span className={`font-normal text-stone-600 tabular-nums ${className}`}>
      · Reliability score: {score === null ? "New rider" : `${score}/100`}
    </span>
  );
}
