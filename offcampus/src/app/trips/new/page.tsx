import { requireProfile } from "@/lib/session";
import { CATEGORY_LABELS, listHotspots } from "@/lib/hotspots";
import { addDays, localDateString } from "@/lib/time";
import { MAX_DAYS_AHEAD } from "@/lib/trip-rules";
import { TripForm, type HotspotOption } from "./TripForm";

export default async function NewTripPage({
  searchParams,
}: {
  searchParams: Promise<{ to?: string }>;
}) {
  const user = await requireProfile();
  const { to } = await searchParams;
  const hotspots = await listHotspots(user.schoolId);

  // Only send the browser what the form needs.
  const options: HotspotOption[] = hotspots.map((h) => ({
    id: h.id,
    name: h.name,
    category: h.category,
    icon: CATEGORY_LABELS[h.category].icon,
    servedByShuttle: h.servedByShuttle,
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
          campusLabel="Campus"
          today={today}
          maxDate={addDays(today, MAX_DAYS_AHEAD)}
          // /trips/new?to=sfo preselects a hotspot (used by links on the board)
          initialHotspotId={hotspots.find((h) => h.slug === to)?.id}
        />
      </div>
    </div>
  );
}
