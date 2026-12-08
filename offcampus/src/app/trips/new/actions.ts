"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireProfile } from "@/lib/session";
import { readTripForm, type TripData } from "@/lib/trip-form";
import { queueNotifications } from "@/lib/notify";
import { alertsForNewTrip } from "@/lib/trip-alerts";
import { clusterTrip } from "@/lib/destinations";
import { findMatchesForTrip } from "@/lib/match-queries";
import { approvedMembers, approvedTrips, shareFor } from "@/lib/pools";
import { formatRange } from "@/lib/cost";
import { formatDayLabel, formatWindow, formatTime } from "@/lib/time";
import { routeLabel } from "@/lib/trips";
import { requestToJoin } from "@/app/pools/actions";
import type { Trip } from "@prisma/client";

/** A ride already going your way, shown before you post ("Good news!"). */
export type RideOption = {
  kind: "pool" | "trip";
  id: string;
  from: string; // "Stanford"
  to: string; // "San José Mineta International Airport"
  leavingFrom: string; // the meeting spot if it's set, else where it starts
  terminals: string[]; // airport terminals the riders picked (doesn't stop a match, just good to know)
  sameStop: boolean; // false = their drop-off is a different place a few blocks from yours
  people: { name: string; score: number }[];
  riders: number; // how many people are already in it (a group of 2 counts as 2)
  when: string; // "Tomorrow · 10:15 AM – 12:45 PM"
  price: string; // "~$12–19 each"
};

export type TripFormState = { error?: string } | undefined;

// A student can have at most this many upcoming trips at once (anti-spam).
const MAX_ACTIVE_TRIPS = 10;

/**
 * While you fill in the Post form, it asks "is anyone already going my way?"
 * (nothing is saved). Returns the rides you could join, or an empty list.
 */
export async function checkRides(
  formData: FormData,
): Promise<{ ready: boolean; options: RideOption[] }> {
  const user = await requireProfile();
  const result = await readTripForm(formData, user);
  if ("error" in result) return { ready: false, options: [] }; // not filled in enough yet
  return { ready: true, options: await ridesGoingMyWay(result.data, user) };
}

/**
 * The Post form's buttons (sent as "intent"):
 *   "post"          Post my ride (no one matched, or you'd rather have your own).
 *   "join:pool:ID"  Join that ride: posts your side of the trip and asks to join, in one step.
 *   "join:trip:ID"
 */
export async function createTrip(
  _prev: TripFormState,
  formData: FormData,
): Promise<TripFormState> {
  const user = await requireProfile();
  const tz = user.school.timezone;
  const result = await readTripForm(formData, user);
  if ("error" in result) return result;
  const intent = String(formData.get("intent") ?? "post");

  // ── Anti-spam ──
  const activeTrips = await prisma.trip.count({
    where: {
      userId: user.id,
      status: { in: ["OPEN", "POOLED"] },
      latestDeparture: { gte: new Date() },
    },
  });
  if (activeTrips >= MAX_ACTIVE_TRIPS) {
    return {
      error: `You already have ${MAX_ACTIVE_TRIPS} upcoming trips. Cancel one before posting another.`,
    };
  }

  const join = intent.match(/^join:(pool|trip):([\w-]{1,40})$/);

  const trip = await prisma.trip.create({
    data: { ...result.data, userId: user.id, schoolId: user.schoolId },
  });

  // After the page responds: group the destination with similar ones (for
  // suggested hotspots), then tell matching students and ride-alert holders.
  // Joining someone? Then don't announce a new ride: you're riding with them.
  queueNotifications(async () => {
    if (!trip.hotspotId) await clusterTrip(trip.id);
    return join ? [] : alertsForNewTrip(trip, user, tz);
  });

  if (join) {
    // Same checks as every "Ask to join" button. It takes you to the ride.
    const ask = new FormData();
    ask.set("myTripId", trip.id);
    ask.set(join[1] === "pool" ? "poolId" : "targetTripId", join[2]);
    await requestToJoin(ask);
  }

  redirect(`/trips/${trip.id}?posted=1`);
}

/** Up to 3 rides you could join right now: groups first (they already have people). */
async function ridesGoingMyWay(
  data: TripData,
  user: Awaited<ReturnType<typeof requireProfile>>,
): Promise<RideOption[]> {
  const tz = user.school.timezone;
  const home = user.school.shortName;
  const campus = { lat: user.school.campusLat, lng: user.school.campusLng };
  // Your trip as if it were posted (nothing is saved).
  const draft = {
    ...data,
    id: "draft",
    userId: user.id,
    schoolId: user.schoolId,
    status: "OPEN",
    listed: true,
  } as unknown as Trip;
  const matches = await findMatchesForTrip(draft, user.id);
  // Same hotspot, or the same typed-in place. Anything else that matched is a
  // nearby but different stop, which we point out so nobody is surprised.
  const sameStop = (other: { hotspotId: string | null; placeName: string }) =>
    data.hotspotId ? other.hotspotId === data.hotspotId : !other.hotspotId && other.placeName === data.placeName;
  const when = (start: Date, end: Date) =>
    `${formatDayLabel(start, tz)} · ${formatWindow(start, end, tz)}`;

  const pools: RideOption[] = matches.pools.map(({ pool }) => {
    const trips = approvedTrips(pool);
    const { from, to } = routeLabel(pool.direction, pool.placeName, home);
    return {
      kind: "pool",
      id: pool.id,
      from,
      to,
      leavingFrom: pool.pickupSpot ?? from,
      sameStop: sameStop(pool),
      terminals: [...new Set(trips.map((t) => t.airportTerminal).filter((x): x is string => Boolean(x)))],
      people: approvedMembers(pool).map((m) => ({
        name: m.user.firstName ?? "A rider",
        score: m.user.reliabilityScore,
      })),
      riders: trips.reduce((n, t) => n + t.partySize, 0),
      when: pool.pickupTime
        ? `${formatDayLabel(pool.pickupTime, tz)} · ${formatTime(pool.pickupTime, tz)}`
        : when(pool.windowStart, pool.windowEnd),
      price: `~${formatRange(shareFor([...trips, draft], campus, pool.carSize).perPerson)} each`,
    };
  });
  const singles: RideOption[] = matches.trips.map(({ trip: t }) => {
    const { from, to } = routeLabel(t.direction, t.placeName, home);
    // A student's own campus spot is private until you ride together, so just say "Stanford".
    const leavingFrom =
      t.direction === "TO_CAMPUS" && t.airportTerminal
        ? `${from}, ${t.airportTerminal}`
        : from;
    return {
      kind: "trip" as const,
      id: t.id,
      from,
      to,
      leavingFrom,
      sameStop: sameStop(t),
      terminals: t.airportTerminal ? [t.airportTerminal] : [],
      people: [
        {
          name: t.user.firstName ?? "A student",
          score: t.user.reliabilityScore,
        },
      ],
      riders: t.partySize,
      when: when(t.earliestDeparture, t.latestDeparture),
      price: `~${formatRange(shareFor([t, draft], campus, t.wantsXl ? "XL" : "STANDARD").perPerson)} each`,
    };
  });
  return [...pools, ...singles].slice(0, 3);
}
