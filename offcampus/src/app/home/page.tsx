import { requireProfile } from "@/lib/session";
import { CATEGORY_LABELS, listHotspots } from "@/lib/hotspots";

// The signed-in home screen. In Milestone 2 this becomes the ride board.
export default async function HomePage() {
  const user = await requireProfile();
  const hotspots = await listHotspots(user.schoolId);

  return (
    <div className="space-y-6 pt-4">
      <div>
        <h1 className="text-2xl font-bold">Hi {user.firstName} 👋</h1>
        <p className="text-slate-600">You&apos;re verified at {user.school.name}.</p>
      </div>

      <div className="rounded-2xl bg-indigo-50 p-4 text-sm text-indigo-900">
        <strong>Coming next:</strong> post a trip and browse the ride board (Milestone 2).
      </div>

      <section>
        <h2 className="mb-2 font-semibold">Popular destinations</h2>
        <ul className="space-y-2">
          {hotspots.map((h) => (
            <li key={h.id} className="card flex items-center gap-3 py-3">
              <span className="text-xl">{CATEGORY_LABELS[h.category].icon}</span>
              <div className="flex-1">
                <p className="font-medium">{h.name}</p>
                {h.servedByShuttle && (
                  <p className="text-xs text-emerald-700">Free campus shuttle goes here too</p>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
