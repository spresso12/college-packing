// The "Near me" tab: find students leaving from near where you are right now.
import { requireProfile } from "@/lib/session";
import { NEARBY_HOURS } from "@/lib/nearby";
import { NearbyRides } from "./NearbyRides";

export const metadata = { title: "Near me · OffCampus" };

export default async function NearbyPage() {
  await requireProfile();
  return (
    <div className="space-y-6 pt-4">
      <div>
        <h1 className="text-2xl font-bold text-stone-900">Near me</h1>
        <p className="text-stone-600">Find students leaving from where you are. Great when you land at the airport.</p>
      </div>

      <NearbyRides />

      {/* How it works: always open, short, in plain words. */}
      <section className="space-y-3">
        <h2 className="section-title">How it works</h2>
        <ol className="card space-y-3">
          <Step n={1} title="You share your location once">
            Your phone asks first. We use it only for this search, then forget it. No one ever sees where you are.
          </Step>
          <Step n={2} title="We look for rides starting near you">
            Rides from students at your school that start close to you and leave in the next {NEARBY_HOURS} hours. At the airport, that&apos;s students heading back to campus. On campus, it&apos;s rides leaving campus.
          </Step>
          <Step n={3} title="Tap one to ride together">
            Ask to join, and you&apos;ll split the fare once they say yes. Nothing fits? Post your ride and we&apos;ll tell you when someone matches.
          </Step>
        </ol>
        <p className="text-sm text-stone-600">
          It only finds students on OffCampus. Uber and Lyft don&apos;t share who is riding, so we can&apos;t see people in those apps.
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
