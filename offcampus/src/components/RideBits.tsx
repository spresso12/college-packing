// Small shared pieces for ride cards (PoolCard, TripCard), so every ride in
// the app reads the same way, top to bottom:
//
//   Today · 12:45 AM                        [Matched]   <- when + status
//   Stanford → San Francisco International Airport      <- where (bold, black)
//   ───────────────────────────────────────────
//   (T)(S) You and Sia · 2 seats left                  <- who
//   [Women only] [UberXL]                               <- only tags that matter
//
// Readable on purpose, and compact (the board lists many): three text sizes
// (the time biggest and bold, where it's going in dark semibold, small only
// for tags), two
// text colors (dark for what matters, grey for details). Color is used only for status (green = all set, amber = waiting).
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Ico } from "@/components/icons";
import { ReliabilityScore } from "@/components/ReliabilityScore";

export type Tone = "good" | "waiting" | "brand" | "quiet";

const TONES: Record<Tone, string> = {
  good: "bg-emerald-50 text-emerald-800 ring-emerald-200", // matched, booked
  waiting: "bg-amber-50 text-amber-900 ring-amber-200", // looking, requested
  brand: "bg-brand-50 text-brand-800 ring-brand-200", // an open group you can join
  quiet: "bg-stone-100 text-stone-600 ring-stone-200", // cancelled, done
};

/** The ride's status in plain words, top right of a card. */
export function StatusChip({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-sm font-semibold ring-1 ring-inset ${TONES[tone]}`}>
      {children}
    </span>
  );
}

/** A quiet grey tag ("Women only", "UberXL"). */
export function Chip({ icon, children }: { icon?: LucideIcon; children: ReactNode }) {
  return (
    <span className="chip">
      {icon && <Ico as={icon} />}
      {children}
    </span>
  );
}

/** "You and Sia", "You, Sia and Maya", "Sia". Me first, as "You". */
export function peopleLabel(names: (string | null | undefined)[], includesMe: boolean): string {
  const list = [...(includesMe ? ["You"] : []), ...names.map((n) => n || "A student")];
  if (list.length <= 1) return list[0] ?? "";
  return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}

/**
 * "You, Maya 98/100 and Jordan 95/100": names with each person's reliability score
 * right after their name. Long groups end in "and 2 more".
 */
export function PeopleWithScores({ people, includesMe, max = 3 }: { people: { name: string | null; score: number | null }[]; includesMe?: boolean; max?: number }) {
  // score null = new rider; "You" shows no score at all.
  const list: { name: string; score: number | null; me?: boolean }[] = [
    ...(includesMe ? [{ name: "You", score: null, me: true }] : []),
    ...people.map((p) => ({ name: p.name || "A student", score: p.score })),
  ];
  const shown = list.length > max ? list.slice(0, max - 1) : list;
  const more = list.length - shown.length;
  return (
    <>
      {shown.map((p, i) => (
        <span key={i}>
          {i > 0 && (i === shown.length - 1 && more === 0 ? " and " : ", ")}
          {p.name}
          {!p.me && <ReliabilityScore score={p.score} />}
        </span>
      ))}
      {more > 0 && ` and ${more} more`}
    </>
  );
}
