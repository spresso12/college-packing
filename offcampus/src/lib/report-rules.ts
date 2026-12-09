// What you can report someone you rode with for. Only reliability, and each
// one changes their reliability score by a fixed amount (RELIABILITY_DELTAS in
// lib/reliability.ts). The person is never told who reported them or how many
// points it cost. Used by the /report page and its server action.
//
// Two cases:
//   "rode": they were in the ride with you (after the leave time has passed)
//   "left": they left the ride, and you're still in it (or left after them)

/** Every report choice: what the reporter sees, and what it records. */
export const REPORT_TYPES = {
  no_show: { label: "Didn't show up", hint: "−50 reliability points", event: "NO_SHOW", reason: "NO_SHOW" },
  late: { label: "Was late", hint: "−20 reliability points", event: "LATE_ARRIVAL", reason: "OTHER" },
  unpaid: { label: "Didn't pay their share", hint: "Their reliability score goes to 0", event: "UNPAID_SHARE", reason: "PAYMENT" },
  left_late: { label: "Left at the last minute", hint: "−10 reliability points", event: "LATE_CANCEL", reason: "OTHER" },
} as const;
export type ReportType = keyof typeof REPORT_TYPES;

export type ReportMode = "rode" | "left";

/** Which choices each case offers. */
export const REPORT_CHOICES: Record<ReportMode, ReportType[]> = {
  rode: ["no_show", "late", "unpaid"],
  left: ["left_late"],
};

type Membership = { status: string; leftAt: Date | null };

/**
 * Can `me` report `target` in this ride, and how? Null if not.
 * A rider who left can be rated by the ones still in it, or by someone who
 * left later than they did (they were left behind too).
 */
export function reportModeFor(me: Membership | undefined, target: Membership | undefined): ReportMode | null {
  if (!me || !target) return null;
  if (target.status === "APPROVED" && me.status === "APPROVED") return "rode";
  if (target.status === "LEFT" && target.leftAt) {
    if (me.status === "APPROVED") return "left";
    if (me.status === "LEFT" && me.leftAt && me.leftAt > target.leftAt) return "left";
  }
  return null;
}
