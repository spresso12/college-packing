import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireProfile } from "@/lib/session";
import { listHotspots } from "@/lib/hotspots";
import { formatDayLabel, isDateString, localDateString } from "@/lib/time";
import { AlertForm } from "./AlertForm";
import { deleteRideAlert } from "./actions";
import { CircleCheck } from "lucide-react";
import { Ico } from "@/components/icons";

export const metadata = { title: "Ride alerts · OffCampus" };

// /alerts?to=sfo&date=2026-12-12&dir=FROM_CAMPUS (prefilled from the ride board)
export default async function AlertsPage({
  searchParams,
}: {
  searchParams: Promise<{ to?: string; date?: string; dir?: string; created?: string }>;
}) {
  const user = await requireProfile();
  const tz = user.school.timezone;
  const params = await searchParams;
  const today = localDateString(new Date(), tz);

  const [hotspots, alerts] = await Promise.all([
    listHotspots(user.schoolId),
    prisma.waitlistRequest.findMany({
      where: { userId: user.id, isActive: true },
      orderBy: { date: "asc" },
    }),
  ]);

  return (
    <div className="space-y-5 pt-4">
      <div>
        <Link href="/board" className="text-sm text-brand-600">← Rides</Link>
        <h1 className="mt-1 text-2xl font-bold">Ride alerts</h1>
      </div>

      {params.created && <div className="rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-800"><Ico as={CircleCheck} className="mr-1" />Alert saved.</div>}

      <div className="card">
        <AlertForm
          hotspots={hotspots.map((h) => ({ id: h.id, name: h.name, slug: h.slug }))}
          initial={{
            direction: params.dir ?? "FROM_CAMPUS",
            hotspotSlug: params.to ?? "",
            date: params.date && isDateString(params.date) && params.date >= today ? params.date : "",
          }}
          minDate={today}
        />
      </div>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-stone-600">Your alerts</h2>
        {alerts.length === 0 && <p className="text-sm text-stone-600">None yet.</p>}
        {alerts.map((a) => (
          <form key={a.id} action={deleteRideAlert} className="card flex items-center justify-between gap-2 text-sm">
            <input type="hidden" name="alertId" value={a.id} />
            <span>
              <span className="font-medium">
                {a.direction === "FROM_CAMPUS" ? `To ${a.placeName}` : `${a.placeName} → campus`}
              </span>
              <span className="block text-sm text-stone-600">
                {formatDayLabel(a.date, tz)} · {a.notifiedAt ? "Someone posted this ride" : "Waiting for a ride"}
              </span>
            </span>
            <button type="submit" className="btn-secondary px-3 py-1 text-sm">Delete</button>
          </form>
        ))}
      </section>
    </div>
  );
}
