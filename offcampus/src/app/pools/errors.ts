// Messages for the ?error=<code> values that pool actions redirect with.
import { MATCH_FAILURE_MESSAGES } from "@/lib/matching";

export const POOL_ERRORS: Record<string, string> = {
  ...MATCH_FAILURE_MESSAGES,
  trip: "Pick one of your own upcoming open trips to join with.",
  too_many: "You have 5 join requests waiting. Withdraw one before asking again.",
  unavailable: "That ride isn't available.",
  already: "You've already asked to join (or you're in) this pool.",
  declined: "The organizer declined your request for this pool.",
  pool_closed: "This pool isn't taking new riders.",
  not_organizer: "Only the organizer can approve requests.",
  stale: "That request was already handled.",
  pickup_spot: "Choose a pickup spot from the list, or type one in.",
  pickup_time: "The pickup time has to be inside the shared window.",
  pickup_note: "Keep the pickup spot and note short (80 characters each).",
  trip_gone: "That student's trip is no longer open, so the request was closed.",
};
