// "Where are you going?": the form for a new ride, with everything it needs
// loaded. Shown at the top of the Rides tab. While you fill it in, it shows
// rides you could join; if there's none, you post yours (see TripForm).
import { placeMapQuery, spotNote, terminalSpots } from "@/lib/meetup";
import { payAppsLabel } from "@/lib/profile-options";
import { listHotspots } from "@/lib/hotspots";
import { addDays, defaultTripWindow, isDateString, isTimeString, localDateString } from "@/lib/time";
import { MAX_DAYS_AHEAD } from "@/lib/trip-rules";
import { prisma } from "@/lib/db";
import type { requireProfile } from "@/lib/session";
import { NewTripForm, type CampusSpotOption, type HotspotOption } from "./TripForm";

/** Optional starting values from a link, e.g. /board?to=sfo&date=2026-12-12. */
export type NewRideParams = { to?: string; dir?: string; date?: string; earliest?: string; latest?: string };

export async function NewRideForm({ user, params }: { user: Awaited<ReturnType<typeof requireProfile>>; params: NewRideParams }) {
  const { to, dir, date, earliest, latest } = params;
  const [hotspots, spots] = await Promise.all([
    listHotspots(user.schoolId),
    prisma.campusSpot.findMany({
      where: { schoolId: user.schoolId, isActive: true, hotspotId: null }, // campus spots only
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, meetNote: true, street: true },
    }),
  ]);
  const campusSpots: CampusSpotOption[] = spots;

  // Only send the browser what the form needs.
  const options: HotspotOption[] = hotspots.map((h) => ({
    id: h.id,
    name: h.name,
    address: h.address,
    category: h.category,
    servedByShuttle: h.servedByShuttle,
    terminals: h.terminals,
    terminalSpots: terminalSpots(h.slug),
    pickupSpot: h.meetingSpots[0] ? { name: h.meetingSpots[0].name, note: spotNote(h.meetingSpots[0]), map: placeMapQuery(h.slug) } : null,
    lat: h.lat,
    lng: h.lng,
  }));

  const today = localDateString(new Date(), user.school.timezone);
  // With no times in the link, start from now (rounded to 15 minutes) until 2 hours later.
  const fallback = defaultTripWindow(new Date(), user.school.timezone);
  const linkHasTimes = earliest && isTimeString(earliest) && latest && isTimeString(latest);

  return (
    <NewTripForm
      // Picks up where you left off, unless a link says what to fill in.
      restoreDraft={!to && !dir && !date && !earliest && !latest}
      hotspots={options}
      campusSpots={campusSpots}
      payApps={user.payApps}
      payAppsText={payAppsLabel(user.payApps)}
      canWomenOnly={user.gender === "WOMAN"}
      hasGender={user.gender !== null}
      campusLabel={user.school.shortName}
      today={today}
      maxDate={addDays(today, MAX_DAYS_AHEAD)}
      firstName={user.firstName}
      // ?to=sfo preselects a hotspot (used by links around the app)
      initialHotspotId={hotspots.find((h) => h.slug === to)?.id}
      // Only pass along values that look valid; the server re-checks anyway.
      initial={{
        direction: dir === "FROM_CAMPUS" || dir === "TO_CAMPUS" ? dir : undefined,
        date: date && isDateString(date) ? date : fallback.date,
        earliest: linkHasTimes ? earliest : fallback.earliest,
        latest: linkHasTimes ? latest : fallback.latest,
      }}
    />
  );
}
