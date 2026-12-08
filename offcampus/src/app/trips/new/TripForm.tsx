"use client";

import { startTransition, useActionState, useState } from "react";
import type { HotspotCategory } from "@prisma/client";
import { createTrip, type TripFormState } from "./actions";
import { PlaceSearch } from "./PlaceSearch";
import type { PlaceResult } from "@/lib/geocode";

export type HotspotOption = {
  id: string;
  name: string;
  category: HotspotCategory;
  icon: string;
  servedByShuttle: boolean;
  terminals: string[]; // airports only, e.g. ["Terminal 1", "International"]
};

export type CampusSpotOption = { id: string; name: string };

type Destination =
  | { kind: "hotspot"; hotspot: HotspotOption }
  | { kind: "place"; place: PlaceResult }
  | null;

type Props = {
  hotspots: HotspotOption[];
  campusSpots: CampusSpotOption[];
  campusLabel: string;
  // e.g. "women": shown as "Only ride with other women". Null if no gender in the profile.
  sameGenderLabel: string | null;
  today: string; // YYYY-MM-DD in the school's timezone
  maxDate: string;
  initialHotspotId?: string;
  // Prefill from a "Post a matching trip" link
  initial?: { direction?: "FROM_CAMPUS" | "TO_CAMPUS"; date?: string; earliest?: string; latest?: string };
};

export function TripForm({ hotspots, campusSpots, campusLabel, sameGenderLabel, today, maxDate, initialHotspotId, initial }: Props) {
  const [state, formAction, pending] = useActionState<TripFormState, FormData>(createTrip, undefined);
  const [direction, setDirection] = useState<"FROM_CAMPUS" | "TO_CAMPUS">(initial?.direction ?? "FROM_CAMPUS");
  const [destination, setDestination] = useState<Destination>(() => {
    const h = hotspots.find((x) => x.id === initialHotspotId);
    return h ? { kind: "hotspot", hotspot: h } : null;
  });
  const [searching, setSearching] = useState(false);
  const [campusSpotId, setCampusSpotId] = useState(""); // "" = decide later, "other" = type it

  const isAirport = destination?.kind === "hotspot" && destination.hotspot.category === "AIRPORT";
  const terminals = destination?.kind === "hotspot" ? destination.hotspot.terminals : [];
  const placeLabel =
    destination?.kind === "hotspot" ? destination.hotspot.name : destination?.kind === "place" ? destination.place.publicName : "…";

  // Submit by hand so React doesn't clear the form if the server finds a problem.
  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => formAction(data));
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      {/* ── Direction ── */}
      <fieldset>
        <legend className="label">Which way?</legend>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              ["FROM_CAMPUS", "Leaving campus", `${campusLabel} → ${placeLabel}`],
              ["TO_CAMPUS", "Coming back", `${placeLabel} → ${campusLabel}`],
            ] as const
          ).map(([value, title, sub]) => (
            <button
              key={value}
              type="button"
              onClick={() => setDirection(value)}
              aria-pressed={direction === value}
              className={`rounded-xl border p-3 text-left ${
                direction === value ? "border-indigo-600 bg-indigo-50 ring-2 ring-indigo-200" : "border-slate-300 bg-white"
              }`}
            >
              <span className="block text-sm font-semibold">{title}</span>
              <span className="block truncate text-xs text-slate-500">{sub}</span>
            </button>
          ))}
        </div>
        <input type="hidden" name="direction" value={direction} />
      </fieldset>

      {/* ── Destination ── */}
      <fieldset>
        <legend className="label">{direction === "FROM_CAMPUS" ? "Where to?" : "Coming back from?"}</legend>

        {destination && !searching ? (
          <div className="flex items-center justify-between rounded-xl border border-indigo-600 bg-indigo-50 px-3 py-2.5">
            <span className="text-sm font-medium">
              {destination.kind === "hotspot" ? `${destination.hotspot.icon} ${destination.hotspot.name}` : `📍 ${destination.place.address || destination.place.publicName}`}
            </span>
            <button type="button" onClick={() => setDestination(null)} className="text-sm font-semibold text-indigo-600">
              Change
            </button>
          </div>
        ) : searching ? (
          <div className="space-y-2">
            <PlaceSearch
              onSelect={(place) => {
                setDestination({ kind: "place", place });
                setSearching(false);
              }}
            />
            <button type="button" onClick={() => setSearching(false)} className="text-sm text-slate-600 underline">
              Back to popular places
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {hotspots.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => setDestination({ kind: "hotspot", hotspot: h })}
                className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-sm hover:border-indigo-400"
              >
                {h.icon} {h.name}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setSearching(true)}
              className="rounded-full border border-dashed border-indigo-400 px-3 py-1.5 text-sm font-semibold text-indigo-600"
            >
              🔎 Somewhere else…
            </button>
          </div>
        )}

        {destination?.kind === "hotspot" && destination.hotspot.servedByShuttle && (
          <p className="mt-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">
            💡 A free campus shuttle goes here. You may not need a ride, but you can still post one (e.g. late at night).
          </p>
        )}
        {destination?.kind === "place" && (
          <p className="hint">Other students will see &ldquo;{destination.place.publicName}&rdquo;. Only you see the full address.</p>
        )}

        {/* What the server receives about the destination */}
        <input type="hidden" name="hotspotId" value={destination?.kind === "hotspot" ? destination.hotspot.id : ""} />
        <input type="hidden" name="placeName" value={destination?.kind === "place" ? destination.place.publicName : ""} />
        <input type="hidden" name="placeAddress" value={destination?.kind === "place" ? destination.place.address : ""} />
        <input type="hidden" name="placeLat" value={destination?.kind === "place" ? destination.place.lat : ""} />
        <input type="hidden" name="placeLng" value={destination?.kind === "place" ? destination.place.lng : ""} />
      </fieldset>

      {/* ── When ── */}
      <fieldset className="space-y-3">
        <legend className="label">When can you leave?</legend>
        <input name="date" type="date" required min={today} max={maxDate} defaultValue={initial?.date} className="input" aria-label="Date" />
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-medium text-slate-600" htmlFor="earliest">Earliest</label>
            <input id="earliest" name="earliest" type="time" step={900} required defaultValue={initial?.earliest} className="input" />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-600" htmlFor="latest">Latest</label>
            <input id="latest" name="latest" type="time" step={900} required defaultValue={initial?.latest} className="input" />
          </div>
        </div>
        <p className="hint">A wider window (up to 6 hours) means more matches.</p>
      </fieldset>

      {/* ── Who & what ── */}
      <fieldset className="grid grid-cols-3 gap-3">
        <legend className="label col-span-3">Who and what&apos;s coming?</legend>
        <div>
          <label className="text-xs font-medium text-slate-600" htmlFor="partySize">People</label>
          <select id="partySize" name="partySize" defaultValue="1" className="input">
            {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>
        <div>
          <label className="text-xs font-medium text-slate-600" htmlFor="largeBags">Big suitcases</label>
          <select id="largeBags" name="largeBags" defaultValue="0" className="input">
            {[0, 1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>
        <div>
          <label className="text-xs font-medium text-slate-600" htmlFor="smallBags">Backpacks</label>
          <select id="smallBags" name="smallBags" defaultValue="0" className="input">
            {[0, 1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>
        <p className="hint col-span-3">&ldquo;People&rdquo; includes you. Bring a friend? Count them too.</p>
      </fieldset>

      {/* ── Flight (airports only) ── */}
      {isAirport && (
        <fieldset className="grid grid-cols-2 gap-3">
          <legend className="label col-span-2">
            Flight <span className="font-normal text-slate-400">(optional)</span>
          </legend>
          <div>
            <label className="text-xs font-medium text-slate-600" htmlFor="flightNumber">Flight number</label>
            <input id="flightNumber" name="flightNumber" maxLength={10} placeholder="UA 1520" className="input" />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-600" htmlFor="flightTime">
              {direction === "FROM_CAMPUS" ? "Departs" : "Lands"}
            </label>
            <input id="flightTime" name="flightTime" type="datetime-local" className="input" />
          </div>
          {terminals.length > 0 && (
            <div className="col-span-2">
              <label className="text-xs font-medium text-slate-600" htmlFor="airportTerminal">
                {direction === "FROM_CAMPUS" ? "Drop-off terminal" : "Arriving at terminal"}
              </label>
              {/* key: reset the choice if the airport changes */}
              <select key={destination?.kind === "hotspot" ? destination.hotspot.id : ""} id="airportTerminal" name="airportTerminal" defaultValue="" className="input">
                <option value="">Not sure yet</option>
                {terminals.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
          )}
          <p className="hint col-span-2">
            Only you see the flight number. Others see the time and terminal, which helps match you.
          </p>
        </fieldset>
      )}

      {/* ── Where on campus (private) ── */}
      {campusSpots.length > 0 && (
        <fieldset className="space-y-2">
          <legend className="label">
            {direction === "FROM_CAMPUS" ? "Pickup spot on campus" : "Drop-off spot on campus"}{" "}
            <span className="font-normal text-slate-400">(optional)</span>
          </legend>
          <select
            name="campusSpotId"
            value={campusSpotId}
            onChange={(e) => setCampusSpotId(e.target.value)}
            className="input"
            aria-label="Campus spot"
          >
            <option value="">Decide later with my pool</option>
            {campusSpots.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            <option value="other">Somewhere else on campus…</option>
          </select>
          {campusSpotId && (
            <input
              name="campusSpotNote"
              maxLength={80}
              required={campusSpotId === "other"}
              placeholder={campusSpotId === "other" ? "e.g. outside Lantana Hall" : "Extra detail, e.g. by the bike racks (optional)"}
              className="input"
              aria-label="Campus spot details"
            />
          )}
          <p className="hint">🔒 Only people in your pool will see your pickup spot. Use a public place, not your room.</p>
        </fieldset>
      )}

      {/* ── Extras ── */}
      <div>
        <label className="label" htmlFor="fareEstimate">
          Fare estimate for the whole car <span className="font-normal text-slate-400">(optional)</span>
        </label>
        <div className="relative">
          <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-500">$</span>
          <input id="fareEstimate" name="fareEstimate" inputMode="decimal" placeholder="e.g. 65" className="input pl-7" />
        </div>
        <p className="hint">Check the Uber or Lyft app. If you leave this blank, OffCampus shows a rough estimate.</p>
      </div>

      <div>
        <label className="label" htmlFor="notes">
          Notes <span className="font-normal text-slate-400">(optional)</span>
        </label>
        <textarea id="notes" name="notes" rows={2} maxLength={300} className="input" placeholder="e.g. Flexible by 30 min, quiet ride preferred" />
        <p className="hint">Every student at your school can see this. Don&apos;t include your phone number or address.</p>
      </div>

      {/* These fields aren't shown for non-airport trips but the server expects them. */}
      {!isAirport && (
        <>
          <input type="hidden" name="flightNumber" value="" />
          <input type="hidden" name="flightTime" value="" />
        </>
      )}

      {/* ── Same-gender ride (optional) ── */}
      <div className="rounded-xl bg-slate-50 p-3">
        {sameGenderLabel ? (
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="sameGenderOnly" className="mt-0.5" />
            <span>
              Only ride with other {sameGenderLabel}
              <span className="block text-xs text-slate-500">You&apos;ll only be matched with students who share your gender.</span>
            </span>
          </label>
        ) : (
          <p className="text-xs text-slate-500">
            Want a same-gender ride? Add your gender (private) in your <a href="/profile" className="text-indigo-600 underline">profile</a>.
          </p>
        )}
      </div>

      {state?.error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}

      <button type="submit" disabled={pending || !destination} className="btn-primary w-full">
        {pending ? "Posting…" : destination ? "Post trip" : "Choose a destination first"}
      </button>
    </form>
  );
}
