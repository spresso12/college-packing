// Messages for the ?error=<code> values that pool actions redirect with.
import { MATCH_FAILURE_MESSAGES } from "@/lib/matching";

export const POOL_ERRORS: Record<string, string> = {
  ...MATCH_FAILURE_MESSAGES,
  trip: "Pick one of your upcoming trips to join with.",
  join_details: "Choose how many people (1–3) and suitcases you're bringing.",
  pay_apps: "Add how you'll pay your share in your profile first.",
  too_many: "You have 5 join requests waiting. Withdraw one before asking again.",
  unavailable: "That ride isn't available.",
  already: "You've already asked to join (or you're in) this pool.",
  declined: "The organizer declined your request.",
  pool_closed: "This pool isn't taking new riders.",
  not_organizer: "Only the organizer can accept or decline requests.",
  stale: "That request was already handled.",
  pickup_spot: "Choose a pickup spot from the list, or type one in.",
  pickup_time: "The pickup time has to be inside the shared window.",
  pickup_specific: "For somewhere else, say what to stand in front of AND which street it's on.",
  pickup_note: "Keep the meeting spot short (80 characters) and the note under 200.",
  // The car (older XL rides only)
  // Ride day and after
  checkin_early: "Check-ins open an hour before the ride.",
  not_here: "Check in at the meeting spot from 1 hour before the ride.",
  rating_closed: "Ratings close 14 days after the ride.",
  trip_gone: "That trip is no longer open, so the request was closed.",
  in_other_ride: "You're already in another ride at that time. Leave that one first.",
  in_other_ride_them: "They were just accepted into another ride at that time, so their request was closed.",
  cant_join: "This person can't join this ride, so their request was closed.",
};
