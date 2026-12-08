// Admin: campus meeting spots. These are the landmarks riders meet at before
// one of them books the Uber/Lyft, so each needs a curb where rideshare cars
// are allowed to stop.
import type { CampusSpot } from "@prisma/client";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { formatDayLabel } from "@/lib/time";
import { createSpot, markSpotChecked, updateSpot } from "./actions";

// Re-check spots after this long: construction and road rules change.
const RECHECK_DAYS = 180;

export default async function AdminSpotsPage() {
  const admin = await requireAdmin();
  const tz = admin.school.timezone;
  const [spots, places] = await Promise.all([
    prisma.campusSpot.findMany({
      where: { schoolId: admin.schoolId },
      orderBy: [{ isActive: "desc" }, { sortOrder: "asc" }, { name: "asc" }],
    }),
    prisma.hotspot.findMany({
      where: { schoolId: admin.schoolId, isActive: true, category: { not: "AIRPORT" } },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true },
    }),
  ]);
  // Group the list: campus first, then each destination that has spots.
  const groups = [
    { id: null as string | null, title: admin.school.campusLabel, spots: spots.filter((s) => !s.hotspotId) },
    ...places.map((p) => ({ id: p.id as string | null, title: p.name, spots: spots.filter((s) => s.hotspotId === p.id) })),
  ].filter((g) => g.spots.length > 0);
  const stale = (s: CampusSpot) => !s.checkedAt || Date.now() - s.checkedAt.getTime() > RECHECK_DAYS * 86_400_000;
  const needCheck = spots.filter((s) => s.isActive && stale(s)).length;

  return (
    <div className="space-y-6 pt-4">
      <div>
        <Link href="/admin" className="text-sm text-stone-500">← Admin</Link>
        <h1 className="text-2xl font-bold">Meeting spots</h1>
        <p className="text-sm text-stone-600">
          Where riders meet before booking: on campus for rides out, at destinations for rides back. Be specific: in
          front of what, on which street.
        </p>
      </div>

      <div className={`card space-y-2 text-sm ${needCheck ? "border-amber-300 bg-amber-50" : ""}`}>
        <p className="font-semibold">{needCheck ? `⚠️ ${needCheck} active spot${needCheck === 1 ? "" : "s"} need checking` : "✅ Every active spot is checked"}</p>
        <p>To check a spot: stand there, open <strong>both</strong> the Uber and Lyft apps, and set the pickup pin.</p>
        <ul className="list-disc space-y-1 pl-5 text-stone-700">
          <li>The pin should land on the street listed, with no &ldquo;pickups not allowed here&rdquo; message.</li>
          <li>If an app moves the pin somewhere else, change the pin latitude/longitude below to match (or hide this one).</li>
          <li>Then tap <strong>Mark checked today</strong>. Re-check every {RECHECK_DAYS / 30} months.</li>
        </ul>
      </div>

      <details className="card">
        <summary className="cursor-pointer font-semibold">+ Add a meeting spot</summary>
        <form action={createSpot} className="mt-4">
          <SpotFields places={places} />
          <button type="submit" className="btn-primary mt-4 w-full">Add spot</button>
        </form>
      </details>

      {groups.map((g) => (
      <section key={g.id ?? "campus"} className="space-y-2">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-stone-500">{g.title}</h2>
      <ul className="space-y-3">
        {g.spots.map((s) => (
          <li key={s.id}>
            <details className={`card ${s.isActive ? "" : "opacity-60"}`}>
              <summary className="cursor-pointer">
                <span className="font-medium">{s.name}</span>
                <span className="ml-2 text-xs text-stone-500">
                  {s.street ?? "no street"} · order {s.sortOrder}
                  {!s.isActive && " · hidden"}
                </span>
                <span className={`ml-2 text-xs ${stale(s) ? "text-amber-700" : "text-green-700"}`}>
                  {s.checkedAt ? `checked ${formatDayLabel(s.checkedAt, tz)}` : "not checked"}
                </span>
              </summary>
              <form action={updateSpot} className="mt-4">
                <input type="hidden" name="id" value={s.id} />
                <SpotFields spot={s} places={places} />
                <label className="mt-3 flex items-center gap-2 text-sm">
                  <input type="checkbox" name="isActive" defaultChecked={s.isActive} /> Active (riders can pick it)
                </label>
                <button type="submit" className="btn-primary mt-4 w-full">Save</button>
              </form>
              <div className="mt-3 flex gap-3 text-sm">
                <form action={markSpotChecked}>
                  <input type="hidden" name="id" value={s.id} />
                  <button type="submit" className="btn-secondary py-1.5">✅ Mark checked today</button>
                </form>
                {s.checkedAt && (
                  <form action={markSpotChecked}>
                    <input type="hidden" name="id" value={s.id} />
                    <input type="hidden" name="clear" value="1" />
                    <button type="submit" className="py-1.5 text-stone-500 underline">Clear check</button>
                  </form>
                )}
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${s.lat},${s.lng}`}
                  target="_blank"
                  rel="noreferrer"
                  className="py-1.5 text-stone-500 underline"
                >
                  Map
                </a>
              </div>
            </details>
          </li>
        ))}
      </ul>
      </section>
      ))}
      <p className="hint">
        Spots that came from the config file (<code>prisma/schools.ts</code>) are refreshed from it on{" "}
        <code>npm run db:seed</code> until you mark them checked here.
      </p>
    </div>
  );
}

/** The inputs shared by the "add" and "edit" forms. */
function SpotFields({ spot, places }: { spot?: CampusSpot; places: { id: string; name: string }[] }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="col-span-2">
        <label className="label">Where</label>
        <select name="hotspotId" defaultValue={spot?.hotspotId ?? ""} className="input">
          <option value="">On campus (for rides leaving campus)</option>
          {places.map((p) => <option key={p.id} value={p.id}>At {p.name} (for rides back)</option>)}
        </select>
      </div>
      <div className="col-span-2">
        <label className="label">Landmark</label>
        <input name="name" required maxLength={80} defaultValue={spot?.name} placeholder="Arrillaga Family Dining Commons" className="input" />
      </div>
      <div className="col-span-2">
        <label className="label">Where exactly to stand</label>
        <input
          name="meetNote"
          maxLength={160}
          defaultValue={spot?.meetNote ?? ""}
          placeholder="In front of the main entrance, by the bike racks"
          className="input"
        />
      </div>
      <div>
        <label className="label">Street the car stops on</label>
        <input name="street" maxLength={60} defaultValue={spot?.street ?? ""} placeholder="Arguello Way" className="input" />
      </div>
      <div>
        <label className="label">Order</label>
        <input name="sortOrder" type="number" min={0} max={1000} defaultValue={spot?.sortOrder ?? 100} className="input" />
      </div>
      <div>
        <label className="label">Pin latitude</label>
        <input name="lat" type="number" step="any" required defaultValue={spot?.lat} className="input" />
      </div>
      <div>
        <label className="label">Pin longitude</label>
        <input name="lng" type="number" step="any" required defaultValue={spot?.lng} className="input" />
      </div>
      <p className="hint col-span-2">
        The pin is the curb point riders type into Uber/Lyft. In Google Maps, right-click the curb and click the
        numbers to copy &ldquo;lat, lng&rdquo;. Moving the pin clears the &ldquo;checked&rdquo; date.
      </p>
    </div>
  );
}
