"use client";
// The "new ride alert" form: which way, where, which day.
import { startTransition, useActionState, useState } from "react";
import type { PlaceResult } from "@/lib/geocode";
import { PlaceSearch } from "@/app/trips/new/PlaceSearch";
import { createRideAlert, type AlertFormState } from "./actions";

type Hotspot = { id: string; name: string; icon: string; slug: string };

export function AlertForm({
  hotspots,
  initial,
  minDate,
}: {
  hotspots: Hotspot[];
  initial: { direction: string; hotspotSlug: string; date: string };
  minDate: string;
}) {
  const [state, formAction, pending] = useActionState<AlertFormState, FormData>(createRideAlert, undefined);
  const [direction, setDirection] = useState(initial.direction === "TO_CAMPUS" ? "TO_CAMPUS" : "FROM_CAMPUS");
  const [hotspotId, setHotspotId] = useState(hotspots.find((h) => h.slug === initial.hotspotSlug)?.id ?? "");
  const [place, setPlace] = useState<PlaceResult | null>(null);
  const [searching, setSearching] = useState(false);

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => formAction(data));
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            ["FROM_CAMPUS", "Leaving campus"],
            ["TO_CAMPUS", "Coming back"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={direction === value}
            onClick={() => setDirection(value)}
            className={`rounded-xl border p-2.5 text-sm font-semibold ${direction === value ? "border-brand-600 bg-brand-50" : "border-stone-300 bg-white"}`}
          >
            {label}
          </button>
        ))}
      </div>
      <input type="hidden" name="direction" value={direction} />

      <div>
        <label className="label" htmlFor="alert-place">{direction === "FROM_CAMPUS" ? "Where to?" : "Coming back from?"}</label>
        {searching ? (
          <div className="space-y-2">
            <PlaceSearch
              onSelect={(p) => {
                setPlace(p);
                setHotspotId("");
                setSearching(false);
              }}
            />
            <button type="button" onClick={() => setSearching(false)} className="text-sm text-stone-600 underline">Back</button>
          </div>
        ) : (
          <select
            id="alert-place"
            value={place ? "__place" : hotspotId}
            onChange={(e) => {
              if (e.target.value === "__search") return setSearching(true);
              if (e.target.value === "__place") return;
              setPlace(null);
              setHotspotId(e.target.value);
            }}
            className="input"
          >
            <option value="">Choose…</option>
            {hotspots.map((h) => (
              <option key={h.id} value={h.id}>{h.icon} {h.name}</option>
            ))}
            {place && <option value="__place">📍 {place.publicName}</option>}
            <option value="__search">🔎 Somewhere else…</option>
          </select>
        )}
        <input type="hidden" name="hotspotId" value={place ? "" : hotspotId} />
        <input type="hidden" name="placeName" value={place?.publicName ?? ""} />
        <input type="hidden" name="placeLat" value={place?.lat ?? ""} />
        <input type="hidden" name="placeLng" value={place?.lng ?? ""} />
      </div>

      <div>
        <label className="label" htmlFor="alert-date">Day</label>
        <input id="alert-date" name="date" type="date" required min={minDate} defaultValue={initial.date} className="input" />
      </div>

      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      <button type="submit" disabled={pending} className="btn-primary w-full">
        {pending ? "Saving…" : "🔔 Tell me when someone posts this ride"}
      </button>
    </form>
  );
}
