import { requireProfile } from "@/lib/session";
import { CATEGORY_LABELS, listHotspots } from "@/lib/hotspots";
import { addDays, isDateString, isTimeString, localDateString } from "@/lib/time";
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
      where: { schoolId: user.schoolId, isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true },
    }),
  ]);
  const campusSpots: CampusSpotOption[] = spots;

  // Only send the browser what the form needs.
  const options: HotspotOption[] = hotspots.map((h) => ({
    id: h.id,
    name: h.name,
    category: h.category,
    icon: CATEGORY_LABELS[h.category].icon,
    servedByShuttle: h.servedByShuttle,
    terminals: h.terminals,
  }));

  const today = localDateString(new Date(), user.school.timezone);

  return (
    <div className="space-y-4 pt-4">
      <div>
        <h1 className="text-2xl font-bold">Post a trip</h1>
        <p className="text-sm text-slate-600">We&apos;ll match you with {user.school.shortName} students heading the same way.</p>
      </div>
      <div className="card">
        <TripForm
          hotspots={options}
          campusSpots={campusSpots}
          sameGenderLabel={user.gender ? { WOMAN: "women", MAN: "men", NONBINARY: "non-binary students" }[user.gender] : null}
          campusLabel="Campus"
          today={today}
          maxDate={addDays(today, MAX_DAYS_AHEAD)}
          // /trips/new?to=sfo preselects a hotspot (used by links on the board)
          initialHotspotId={hotspots.find((h) => h.slug === to)?.id}
          // Only pass along values that look valid; the server re-checks anyway.
          initial={{
            direction: dir === "FROM_CAMPUS" || dir === "TO_CAMPUS" ? dir : undefined,
            date: date && isDateString(date) ? date : undefined,
            earliest: earliest && isTimeString(earliest) ? earliest : undefined,
            latest: latest && isTimeString(latest) ? latest : undefined,
          }}
        />
      </div>
    </div>
  );
}
