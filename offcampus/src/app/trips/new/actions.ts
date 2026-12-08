"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireProfile } from "@/lib/session";
import { isDateString, isTimeString, zonedToUtc } from "@/lib/time";
import { checkDepartureWindow } from "@/lib/trip-rules";
import { fitsInOneCar } from "@/lib/vehicle";
import { haversineKm, isValidLatLng } from "@/lib/geo";
import { MAX_DISTANCE_KM } from "@/lib/geocode";

export type TripFormState = { error?: string } | undefined;

// A student can have at most this many upcoming trips at once (anti-spam).
const MAX_ACTIVE_TRIPS = 10;

const TripSchema = z.object({
  direction: z.enum(["FROM_CAMPUS", "TO_CAMPUS"], { message: "Choose whether you're leaving or coming back." }),
  hotspotId: z.string(),
  placeName: z.string().trim().max(120),
  placeAddress: z.string().trim().max(200),
  placeLat: z.string(),
  placeLng: z.string(),
  date: z.string().refine(isDateString, "Choose a date."),
  earliest: z.string().refine(isTimeString, "Choose your earliest departure time."),
  latest: z.string().refine(isTimeString, "Choose your latest departure time."),
  partySize: z.coerce.number().int().min(1).max(4),
  largeBags: z.coerce.number().int().min(0).max(6),
  smallBags: z.coerce.number().int().min(0).max(6),
  notes: z.string().trim().max(300, "Notes must be 300 characters or less."),
  flightNumber: z.string().trim().max(10),
  flightTime: z.string(),
  fareEstimate: z.string().trim(),
  airportTerminal: z.string().trim().max(40),
  campusSpotId: z.string(),
  campusSpotNote: z.string().trim().max(80, "Keep the campus spot short (80 characters)."),
  sameGenderOnly: z.string(),
});

export async function createTrip(_prev: TripFormState, formData: FormData): Promise<TripFormState> {
  const user = await requireProfile();
  const tz = user.school.timezone;

  const parsed = TripSchema.safeParse(Object.fromEntries(
    Object.keys(TripSchema.shape).map((key) => [key, formData.get(key) ?? ""]),
  ));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Please check the form." };
  const input = parsed.data;

  // ── Destination ──
  // If a hotspot was picked, read it from the database: never trust
  // coordinates sent by the browser for a hotspot.
  let destination: { hotspotId: string | null; placeName: string; placeAddress: string | null; placeLat: number; placeLng: number };
  let airportTerminal: string | null = null;
  if (input.hotspotId) {
    const hotspot = await prisma.hotspot.findFirst({
      where: { id: input.hotspotId, schoolId: user.schoolId, isActive: true },
    });
    if (!hotspot) return { error: "That destination isn't available. Pick another." };
    destination = { hotspotId: hotspot.id, placeName: hotspot.name, placeAddress: null, placeLat: hotspot.lat, placeLng: hotspot.lng };
    // The terminal must be one of this airport's terminals.
    if (input.airportTerminal) {
      if (!hotspot.terminals.includes(input.airportTerminal)) return { error: "Pick a terminal from the list." };
      airportTerminal = input.airportTerminal;
    }
  } else {
    const lat = Number(input.placeLat);
    const lng = Number(input.placeLng);
    if (!input.placeName || !isValidLatLng(lat, lng)) return { error: "Choose a destination." };
    const km = haversineKm({ lat: user.school.campusLat, lng: user.school.campusLng }, { lat, lng });
    if (km > MAX_DISTANCE_KM) return { error: "That destination is too far from campus." };
    if (km < 0.3) return { error: "That place is on campus. Pick where you're going." };
    destination = { hotspotId: null, placeName: input.placeName, placeAddress: input.placeAddress || null, placeLat: lat, placeLng: lng };
  }

  // ── Times (typed in the school's local time, stored as UTC) ──
  const earliestDeparture = zonedToUtc(input.date, input.earliest, tz);
  const latestDeparture = zonedToUtc(input.date, input.latest, tz);
  const windowError = checkDepartureWindow(earliestDeparture, latestDeparture);
  if (windowError) return { error: windowError };

  // ── Does this group fit in one car on its own? ──
  const fit = fitsInOneCar([input]);
  if (!fit.ok) {
    return { error: "That much luggage won't fit in a standard car with your group. Consider booking an XL." };
  }

  // ── Optional extras ──
  let flightTime: Date | null = null;
  if (input.flightTime) {
    // <input type="datetime-local"> sends "2026-12-12T10:05"
    const [d, t] = input.flightTime.split("T");
    if (!isDateString(d ?? "") || !isTimeString(t?.slice(0, 5) ?? "")) return { error: "Check the flight time." };
    flightTime = zonedToUtc(d, t.slice(0, 5), tz);
  }

  let costEstimateCents: number | null = null;
  if (input.fareEstimate) {
    const dollars = Number(input.fareEstimate.replace(/[$,]/g, ""));
    if (!Number.isFinite(dollars) || dollars < 0 || dollars > 1000) return { error: "Check the fare estimate." };
    costEstimateCents = Math.round(dollars * 100);
  }

  // ── Pickup / drop-off spot on campus (private: only the pool sees it) ──
  let campusSpotId: string | null = null;
  if (input.campusSpotId && input.campusSpotId !== "other") {
    const spot = await prisma.campusSpot.findFirst({
      where: { id: input.campusSpotId, schoolId: user.schoolId, isActive: true },
      select: { id: true },
    });
    if (!spot) return { error: "That campus spot isn't available. Pick another." };
    campusSpotId = spot.id;
  }
  if (input.campusSpotId === "other" && !input.campusSpotNote) {
    return { error: "Say where on campus, or choose \"Decide later\"." };
  }
  const campusSpotNote = input.campusSpotId ? input.campusSpotNote || null : null;

  // ── Same-gender ride (needs a gender in the profile) ──
  const sameGenderOnly = input.sameGenderOnly === "on";
  if (sameGenderOnly && !user.gender) return { error: "Add your gender in your profile to post a same-gender ride." };

  // ── Anti-spam ──
  const activeTrips = await prisma.trip.count({
    where: { userId: user.id, status: { in: ["OPEN", "POOLED"] }, latestDeparture: { gte: new Date() } },
  });
  if (activeTrips >= MAX_ACTIVE_TRIPS) {
    return { error: `You already have ${MAX_ACTIVE_TRIPS} upcoming trips. Cancel one before posting another.` };
  }

  const trip = await prisma.trip.create({
    data: {
      userId: user.id,
      schoolId: user.schoolId,
      direction: input.direction,
      ...destination,
      earliestDeparture,
      latestDeparture,
      partySize: input.partySize,
      largeBags: input.largeBags,
      smallBags: input.smallBags,
      notes: input.notes || null,
      flightNumber: input.flightNumber.toUpperCase() || null,
      flightTime,
      costEstimateCents,
      airportTerminal,
      campusSpotId,
      campusSpotNote,
      sameGenderOnly,
      riderGender: user.gender, // private copy, used only for matching
    },
  });

  redirect(`/trips/${trip.id}?posted=1`);
}
