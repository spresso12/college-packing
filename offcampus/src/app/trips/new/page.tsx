import { payAppsLabel } from "@/lib/profile-options";
import { shuttleOf } from "@/lib/shuttle";
import { requireProfile } from "@/lib/session";
import { listHotspots } from "@/lib/hotspots";
import { addDays, defaultTripWindow, isDateString, isTimeString, localDateString } from "@/lib/time";
import { MAX_DAYS_AHEAD } from "@/lib/trip-rules";
import { prisma } from "@/lib/db";
import { TripForm, type CampusSpotOption, type HotspotOption } from "./TripForm";

export default async function NewTripPage({
  searchParams,
}: {
  searchParams: Promise<{ to?: string; dir?: string; date?: string; earliest?: string; latest?: string }>;
}) {
  const user = await requireProfile();
  const { to, dir, date, earliest, latest } = await searchParams;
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
    category: h.category,
    servedByShuttle: h.servedByShuttle,
    terminals: h.terminals,
    lat: h.lat,
    lng: h.lng,
  }));

  const today = localDateString(new Date(), user.school.timezone);
  // With no times in the link, start from now (rounded to 15 minutes) until 2 hours later.
  const fallback = defaultTripWindow(new Date(), user.school.timezone);
  const linkHasTimes = earliest && isTimeString(earliest) && latest && isTimeString(latest);

  return (
    <div className="space-y-4 pt-4">
      <h1 className="text-2xl font-bold">Post a trip</h1>
      <div className="card">
        <TripForm
          hotspots={options}
          campusSpots={campusSpots}
          payApps={user.payApps}
          payAppsText={payAppsLabel(user.payApps)}
          canWomenOnly={user.gender === "WOMAN"}
            hasGender={user.gender !== null}
          campusLabel={user.school.shortName}
          shuttle={shuttleOf(user.school)}
          campus={{ lat: user.school.campusLat, lng: user.school.campusLng }}
          today={today}
          maxDate={addDays(today, MAX_DAYS_AHEAD)}
          // /trips/new?to=sfo preselects a hotspot (used by links on the board)
          initialHotspotId={hotspots.find((h) => h.slug === to)?.id}
          // Only pass along values that look valid; the server re-checks anyway.
          initial={{
            direction: dir === "FROM_CAMPUS" || dir === "TO_CAMPUS" ? dir : undefined,
            date: date && isDateString(date) ? date : fallback.date,
            earliest: linkHasTimes ? earliest : fallback.earliest,
            latest: linkHasTimes ? latest : fallback.latest,
          }}
        />
      </div>
    </div>
  );
}
