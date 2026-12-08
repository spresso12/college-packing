// The "Near me" tab: find students who are where you are right now (say, at
// the airport) and want to head back to campus soon, and ride together.
import { redirect } from "next/navigation";
import { requireProfile } from "@/lib/session";
import { NEAR_ME_ENABLED } from "@/lib/features";
import { NearbyRides } from "./NearbyRides";
import { AirportAlertsToggle } from "./AirportAlertsToggle";
import { listHotspots } from "@/lib/hotspots";

export const metadata = { title: "Near me · OffCampus" };

export default async function NearbyPage() {
  // Switched off for now (see lib/features.ts): old links go to Rides.
  if (!NEAR_ME_ENABLED) redirect("/board");
  const user = await requireProfile();
  const home = user.school.shortName; // "Stanford"
  // For airport alerts: a circle of about 1.5 km around each airport.
  const airports = (await listHotspots(user.schoolId))
    .filter((h) => h.category === "AIRPORT")
    .map((h) => ({ id: h.id, name: h.name, lat: h.lat, lng: h.lng, radius: 1500 }));
  return (
    <div className="space-y-6 pt-4">
      <div>
        <h1 className="text-2xl font-bold text-stone-900">Near me</h1>
        <p className="text-stone-600">Find students nearby heading back to {home} now.</p>
      </div>

      <NearbyRides home={home} />

      {/* Only shows inside the iPhone app. */}
      <AirportAlertsToggle airports={airports} home={home} />

      {/* How it works: three short steps, only what matters. */}
      <section className="space-y-3">
        <h2 className="section-title">How it works</h2>
        <ol className="card space-y-3">
          <Step n={1} title="Start looking">Pick how long you&apos;ll wait and how far you&apos;ll go.</Step>
          <Step n={2} title="See who's near">Students looking right now, plus rides leaving soon. Nobody sees your exact spot.</Step>
          <Step n={3} title="Ride together">Tap to team up, then meet and split the fare.</Step>
        </ol>
        <p className="text-sm text-stone-600">Your location is deleted when you stop or your wait ends.</p>
      </section>
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-50 font-semibold text-brand-700">{n}</span>
      <div>
        <p className="font-semibold text-stone-900">{title}</p>
        <p className="text-stone-600">{children}</p>
      </div>
    </li>
  );
}
