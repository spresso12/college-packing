// The "Near me" tab: find students who are where you are right now (say, at
// the airport) and want to head back to campus soon, and ride together.
import { requireProfile } from "@/lib/session";
import { NearbyRides } from "./NearbyRides";
import { AirportAlertsToggle } from "./AirportAlertsToggle";
import { listHotspots } from "@/lib/hotspots";

export const metadata = { title: "Near me · OffCampus" };

export default async function NearbyPage() {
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
        <p className="text-stone-600">Find students right where you are who are heading back to {home} too. Great when you land at the airport.</p>
      </div>

      <NearbyRides home={home} />

      {/* Only shows inside the iPhone app. */}
      <AirportAlertsToggle airports={airports} home={home} />

      {/* How it works: always open, short, in plain words. */}
      <section className="space-y-3">
        <h2 className="section-title">How it works</h2>
        <ol className="card space-y-3">
          <Step n={1} title="Start looking">
            Drag to pick how long you&apos;ll wait (10 minutes to an hour and a half) and how far you&apos;ll go to meet someone (a quarter mile to 5 miles), then tap Start looking. Your phone asks to share your location.
          </Step>
          <Step n={2} title="See who's here">
            You see students within your distance who are also looking right now, and they see you. Distance is measured from each phone&apos;s GPS in a straight line, and anyone whose phone only shares a rough location is asked to turn on Precise Location first. Everyone sees a first name and about how far away, never an exact spot. You also see rides already planned that leave from near you while you wait.
          </Step>
          <Step n={3} title="Ride together">
            Tap Ride together. Once they say yes, you have a shared ride with a chat to meet up and split the fare.
          </Step>
          <Step n={4} title="It turns itself off">
            When your wait time ends, or you tap Stop looking, you disappear from everyone&apos;s list and your location is deleted.
          </Step>
        </ol>
        <p className="text-sm text-stone-600">
          It only finds students on OffCampus: Uber and Lyft don&apos;t share who&apos;s riding.
        </p>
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
