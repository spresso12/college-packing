// A small colored circle that goes right after a person's name, so you can
// tell at a glance how reliable they are: deep green (100) through lighter
// greens, then yellow, orange and red (often cancels late or doesn't show).
// See lib/reliability-color.ts for the exact scale. The score is in the
// tooltip and read out by screen readers, so color is never the only clue.
import { reliabilityRgb } from "@/lib/reliability-color";

export function ReliabilityDot({ score, className = "mr-1" }: { score: number; className?: string }) {
  return (
    <span title={`Reliability ${score}/100`} className={`inline-flex align-[1px] ${className}`}>
      <span
        aria-hidden
        className="inline-block size-3 shrink-0 rounded-full"
        // A thin grey edge keeps the palest greens visible on white.
        style={{ backgroundColor: reliabilityRgb(score), boxShadow: "0 0 0 1.5px white, 0 0 0 2.5px rgb(0 0 0 / 0.12)" }}
      />
      <span className="sr-only">Reliability {score} out of 100</span>
    </span>
  );
}
