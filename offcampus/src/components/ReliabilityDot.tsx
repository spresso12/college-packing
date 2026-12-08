// A small colored circle next to a reliability score, so you can tell at a
// glance: green = reliable (90+), yellow = mostly reliable (75–89),
// red = cancels or no-shows often (under 75). Same cut-offs as
// reliabilityLabel() in lib/reliability.ts. The number is always shown too,
// so the color is never the only clue.
export function reliabilityColor(score: number) {
  if (score >= 90) return "bg-emerald-500";
  if (score >= 75) return "bg-amber-400";
  return "bg-red-500";
}

export function ReliabilityDot({ score }: { score: number }) {
  return (
    <span
      aria-hidden
      className={`mr-1 inline-block size-2.5 shrink-0 rounded-full align-[1px] ring-2 ring-white ${reliabilityColor(score)}`}
    />
  );
}
