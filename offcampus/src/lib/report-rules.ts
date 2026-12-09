// What you can review someone in your ride for. Only reliability: each choice
// lowers their reliability score by a fixed amount (RELIABILITY_DELTAS in
// lib/reliability.ts). Nobody is shown the amounts: not the reviewer, and not
// the person reviewed (who also isn't told who reviewed them). One review per
// person per ride, with one choice.
// Used by the /report page and its server action.
//
// Two cases:
//   "rode": they were in the ride with you (after the leave time has passed)
//   "left": they left the ride, and you're still in it (or left after them)

/** Every review choice: what the reviewer sees, and what it records. */
export const REPORT_TYPES = {
  // Riding together. Amounts (never shown): −50, −20, score to 0, −10.
  no_show: { label: "Never showed up", event: "NO_SHOW", reason: "NO_SHOW" },
  late: { label: "Was late", event: "LATE_ARRIVAL", reason: "OTHER" },
  unpaid: { label: "Didn't pay their share", event: "UNPAID_SHARE", reason: "PAYMENT" },
  no_reply: { label: "Stopped answering messages", event: "NO_REPLY", reason: "OTHER" },
  // Someone who left. Amounts (never shown): −10, −20, −10.
  left_late: { label: "Left at the last minute", event: "LATE_CANCEL", reason: "OTHER" },
  left_waiting: { label: "Left while we were already waiting for them", event: "LEFT_WHILE_WAITING", reason: "OTHER" },
  left_no_reply: { label: "Stopped answering messages, then left", event: "NO_REPLY", reason: "OTHER" },
} as const;
export type ReportType = keyof typeof REPORT_TYPES;

export type ReportMode = "rode" | "left";

/** Which choices each case offers. The reviewer picks exactly one. */
export const REPORT_CHOICES: Record<ReportMode, ReportType[]> = {
  rode: ["no_show", "late", "unpaid", "no_reply"],
  left: ["left_late", "left_waiting", "left_no_reply"],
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
