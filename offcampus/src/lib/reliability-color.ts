// The reliability dot's color: a smooth scale, not three buckets.
// 100 is a deep green, then lighter and lighter greens, then yellow, orange,
// and red for people who often cancel late or don't show up.
// Each score gets a color between the two nearest stops below.

const STOPS: [score: number, rgb: [number, number, number]][] = [
  [100, [21, 128, 61]], // deep green
  [95, [34, 197, 94]], // green
  [90, [74, 222, 128]], // lighter green
  [85, [134, 239, 172]], // lighter still
  [80, [187, 247, 208]], // palest green
  [75, [250, 204, 21]], // yellow
  [65, [249, 115, 22]], // orange
  [50, [239, 68, 68]], // red
  [0, [185, 28, 28]], // deep red
];

/** "rgb(…)" for a score from 0 to 100 (anything outside is clamped). */
export function reliabilityRgb(score: number): string {
  const s = Math.min(100, Math.max(0, Number.isFinite(score) ? score : 0));
  for (let i = 0; i < STOPS.length - 1; i++) {
    const [hiScore, hi] = STOPS[i];
    const [loScore, lo] = STOPS[i + 1];
    if (s <= hiScore && s >= loScore) {
      const t = (s - loScore) / (hiScore - loScore); // 0 at the lower stop, 1 at the higher
      const mix = lo.map((c, k) => Math.round(c + (hi[k] - c) * t));
      return `rgb(${mix.join(", ")})`;
    }
  }
  return "rgb(185, 28, 28)";
}
