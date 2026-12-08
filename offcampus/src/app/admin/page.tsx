import Link from "next/link";
import { requireAdmin } from "@/lib/session";
import { setBreakMode } from "./actions";

export default async function AdminPage() {
  const admin = await requireAdmin();
  const school = admin.school;

  return (
    <div className="space-y-4 pt-4">
      <h1 className="text-2xl font-bold">Admin · {school.shortName}</h1>

      <section className="card space-y-3">
        <div>
          <h2 className="font-semibold">Break / finals-week mode</h2>
          <p className="text-sm text-slate-600">
            Puts airport trips at the top of the ride board and shows a banner. Turn it on in the week before breaks.
          </p>
        </div>
        <form action={setBreakMode} className="flex items-center justify-between">
          <span className={`text-sm font-semibold ${school.breakModeOn ? "text-emerald-700" : "text-slate-500"}`}>
            {school.breakModeOn ? "● On" : "○ Off"}
          </span>
          <input type="hidden" name="on" value={school.breakModeOn ? "false" : "true"} />
          <button type="submit" className={school.breakModeOn ? "btn-secondary py-2" : "btn-primary py-2"}>
            Turn {school.breakModeOn ? "off" : "on"}
          </button>
        </form>
      </section>

      <Link href="/admin/hotspots" className="card flex items-center justify-between">
        <div>
          <h2 className="font-semibold">Hotspots</h2>
          <p className="text-sm text-slate-600">Add or edit destination shortcuts</p>
        </div>
        <span aria-hidden>→</span>
      </Link>

      <p className="text-center text-xs text-slate-400">Analytics and the moderation queue arrive in Milestones 5–6.</p>
    </div>
  );
}
