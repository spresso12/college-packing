// What you can report someone you rode with for. Only reliability, and each
// one changes their reliability score by a fixed amount (RELIABILITY_DELTAS in
// lib/reliability.ts). Nobody is shown the amounts: not the person reporting,
// and not the person reported (who also isn't told who reported them).
// Used by the /report page and its server action.
//
// Two cases:
//   "rode": they were in the ride with you (after the leave time has passed)
//   "left": they left the ride, and you're still in it (or left after them)

/** Every report choice: what the reporter sees, and what it records. */
export const REPORT_TYPES = {
  // Amounts (never shown): −50, −20, score to 0, −10.
  no_show: { label: "Didn't show up", event: "NO_SHOW", reason: "NO_SHOW" },
  late: { label: "Was late", event: "LATE_ARRIVAL", reason: "OTHER" },
  unpaid: { label: "Didn't pay their share", event: "UNPAID_SHARE", reason: "PAYMENT" },
  left_late: { label: "Left at the last minute", event: "LATE_CANCEL", reason: "OTHER" },
} as const;
export type ReportType = keyof typeof REPORT_TYPES;

export type ReportMode = "rode" | "left";

/** Which choices each case offers. */
export const REPORT_CHOICES: Record<ReportMode, ReportType[]> = {
  rode: ["no_show", "late", "unpaid"],
  left: ["left_late"],
};

type Membership = { status: string; leftAt: Date | null; leaveReason?: string | null };

/**
 * Can `me` report `target` in this ride, and how? Null if not.
 * A rider who left can be rated by the ones still in it, or by someone who
 * left later than they did (they were left behind too), unless they left
 * because their flight changed.
 */
export function reportModeFor(me: Membership | undefined, target: Membership | undefined): ReportMode | null {
  if (!me || !target) return null;
  if (target.status === "APPROVED" && me.status === "APPROVED") return "rode";
  // Left because their flight changed or got delayed: not their fault, nothing to rate.
  if (target.status === "LEFT" && target.leftAt && target.leaveReason !== "flight_delayed") {
    if (me.status === "APPROVED") return "left";
    if (me.status === "LEFT" && me.leftAt && me.leftAt > target.leftAt) return "left";
  }
  return null;
}
