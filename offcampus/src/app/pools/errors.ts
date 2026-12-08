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
  // Booking and paying
  not_member: "Only riders in this pool can do that.",
  already_booked: "The ride is already booked.",
  not_booked: "The ride hasn't been booked yet.",
  not_booker: "Only the booker can do that.",
  phone: "Enter a phone number the booker can use to add you to Uber's Split Fare.",
  share_phone: "Tick the box to share your number with the booker, or ask them to switch to \"pay me back\".",
  handle: "That Venmo, Cash App or Zelle detail doesn't look right.",
  no_handle: "Add at least one way riders can pay you back (Venmo, Cash App or Zelle).",
  too_few: "You need at least 2 riders to book.",
  not_confirmed: "Everyone has to confirm their share before you book.",
  fare: "Enter the fare in dollars, e.g. 58.40.",
  fare_needed: "Enter the fare from the app so everyone knows exactly what to pay you.",
  someone_paid: "Someone has already paid, so the booking can't be undone. Sort it out in the chat.",
  too_early: "You can report a missing payment once the ride has started.",
  // Ride day and after
  checkin_early: "Check-ins open an hour before the ride.",
  noshow_early: "You can report a no-show once the ride's time window has started.",
  noshow_checked_in: "They checked in as picked up, so they can't be reported as a no-show. Use Report if something's wrong.",
  rating_closed: "Ratings close 14 days after the ride.",
  trip_gone: "That student's trip is no longer open, so the request was closed.",
};
