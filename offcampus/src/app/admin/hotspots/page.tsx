import type { Hotspot } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { CATEGORY_LABELS } from "@/lib/hotspots";
import { createHotspot, updateHotspot } from "./actions";

export default async function AdminHotspotsPage() {
  const admin = await requireAdmin();
  const hotspots = await prisma.hotspot.findMany({
    where: { schoolId: admin.schoolId },
    orderBy: [{ isActive: "desc" }, { sortOrder: "asc" }, { name: "asc" }],
  });

  return (
    <div className="space-y-6 pt-4">
      <div>
        <h1 className="text-2xl font-bold">Hotspots</h1>
        <p className="text-sm text-slate-600">
          Shortcut destinations for {admin.school.name}. Lower &ldquo;order&rdquo; shows first. Untick
          &ldquo;active&rdquo; to hide one without deleting it.
        </p>
      </div>

      <details className="card" open={hotspots.length === 0}>
        <summary className="cursor-pointer font-semibold">+ Add a hotspot</summary>
        <form action={createHotspot} className="mt-4">
          <HotspotFields />
          <button type="submit" className="btn-primary mt-4 w-full">Add hotspot</button>
        </form>
      </details>

      <ul className="space-y-3">
        {hotspots.map((h) => (
          <li key={h.id}>
            <details className={`card ${h.isActive ? "" : "opacity-60"}`}>
              <summary className="cursor-pointer">
                <span className="mr-2">{CATEGORY_LABELS[h.category].icon}</span>
                <span className="font-medium">{h.name}</span>
                <span className="ml-2 text-xs text-slate-500">
                  {h.source.toLowerCase()} · order {h.sortOrder}
                  {!h.isActive && " · hidden"}
                </span>
              </summary>
              <form action={updateHotspot} className="mt-4">
                <input type="hidden" name="id" value={h.id} />
                <HotspotFields hotspot={h} />
                <label className="mt-3 flex items-center gap-2 text-sm">
                  <input type="checkbox" name="isActive" defaultChecked={h.isActive} /> Active
                </label>
                <button type="submit" className="btn-primary mt-4 w-full">Save</button>
              </form>
            </details>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The inputs shared by the "add" and "edit" forms. */
function HotspotFields({ hotspot }: { hotspot?: Hotspot }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="col-span-2">
        <label className="label">Name</label>
        <input name="name" required defaultValue={hotspot?.name} className="input" />
      </div>
      <div>
        <label className="label">Category</label>
        <select name="category" defaultValue={hotspot?.category ?? "OTHER"} className="input">
          {Object.entries(CATEGORY_LABELS).map(([value, { label }]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="label">Order</label>
        <input name="sortOrder" type="number" min={0} max={1000} defaultValue={hotspot?.sortOrder ?? 100} className="input" />
      </div>
      <div>
        <label className="label">Latitude</label>
        <input name="lat" type="number" step="any" required defaultValue={hotspot?.lat} className="input" />
      </div>
      <div>
        <label className="label">Longitude</label>
        <input name="lng" type="number" step="any" required defaultValue={hotspot?.lng} className="input" />
      </div>
      <p className="hint col-span-2">
        Tip: in Google Maps, right-click a spot and click the numbers to copy &ldquo;lat, lng&rdquo;. (Place search
        arrives in Milestone 2.)
      </p>
      <label className="col-span-2 flex items-center gap-2 text-sm">
        <input type="checkbox" name="servedByShuttle" defaultChecked={hotspot?.servedByShuttle} /> A free campus
        shuttle goes here
      </label>
    </div>
  );
}
