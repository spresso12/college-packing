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
  pickup_specific: "For somewhere else, say what to stand in front of AND the street the car stops on.",
  pickup_note: "Keep the meeting spot short (80 characters) and the note under 200.",
  // The car (older XL rides only)
  not_car_chooser: "Only the organizer can change the car.",
  xl_requested: "A rider asked for an UberXL, so this ride stays an UberXL.",
  car_too_small: "Everyone won't fit in a regular car. Keep the UberXL.",
  // Ride day and after
  checkin_early: "Check-ins open an hour before the ride.",
  noshow_early: "You can report a no-show once the ride's time window has started.",
  noshow_checked_in: "They checked in, so they can't be reported as a no-show. Use Report if something's wrong.",
  not_here: "Check in at the meeting spot from 1 hour before the ride.",
  rating_closed: "Ratings close 14 days after the ride.",
  trip_gone: "That trip is no longer open, so the request was closed.",
};
