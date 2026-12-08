"use client";

import { startTransition, useActionState, useState } from "react";
import type { HotspotCategory } from "@prisma/client";
import { createTrip, type TripFormState } from "./actions";
import { updateTrip } from "../[id]/actions";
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

/** A campus meeting spot: a landmark, where exactly to stand, and the street the car stops on. */
export type CampusSpotOption = { id: string; name: string; meetNote: string | null; street: string | null };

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
  payApps: string[]; // from the profile
  payAppsText: string; // "Uber, Venmo"
  today: string; // YYYY-MM-DD in the school's timezone
  maxDate: string;
  initialHotspotId?: string;
  // Starting values: from a "Post a matching trip" link, or the trip being edited.
  initial?: TripFormValues;
  // Editing an existing trip (instead of posting a new one).
  editTripId?: string;
  // In a pool with others: where you're going can't change.
  placeLocked?: boolean;
};

/** What the form starts with. Every field is optional. */
export type TripFormValues = {
  direction?: "FROM_CAMPUS" | "TO_CAMPUS";
  place?: PlaceResult; // a custom place (not a hotspot)
  date?: string;
  earliest?: string;
  latest?: string;
  partySize?: number;
  largeBags?: number;
  smallBags?: number;
  flightNumber?: string;
  flightTime?: string; // "2026-12-12T10:05"
  airportTerminal?: string;
  campusSpotId?: string; // a spot id, or "other"
  campusSpotNote?: string;
  fareEstimate?: string; // dollars
  notes?: string;
  sameGenderOnly?: boolean;
  appSplitOnly?: boolean;
};

export function TripForm({
  hotspots, campusSpots, campusLabel, sameGenderLabel, payApps, payAppsText, today, maxDate, initialHotspotId, initial, editTripId, placeLocked,
}: Props) {
  const editing = Boolean(editTripId);
  const [state, formAction, pending] = useActionState<TripFormState, FormData>(editing ? updateTrip : createTrip, undefined);
  const [direction, setDirection] = useState<"FROM_CAMPUS" | "TO_CAMPUS">(initial?.direction ?? "FROM_CAMPUS");
  const [destination, setDestination] = useState<Destination>(() => {
    const h = hotspots.find((x) => x.id === initialHotspotId);
    if (h) return { kind: "hotspot", hotspot: h };
    return initial?.place ? { kind: "place", place: initial.place } : null;
  });
  const [searching, setSearching] = useState(false);
  // "" = decide later, "other" = type it
  const [campusSpotId, setCampusSpotId] = useState(initial?.campusSpotId ?? "");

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
      {editTripId && <input type="hidden" name="tripId" value={editTripId} />}
      {placeLocked && (
        <p className="rounded-xl bg-stone-50 p-3 text-sm text-stone-600">
          🚗 You&apos;re in a pool, so the destination is locked. Other changes must still fit your pool, and
          they&apos;ll be told.
        </p>
      )}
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
              disabled={placeLocked}
              aria-pressed={direction === value}
              className={`rounded-xl border p-3 text-left ${
                direction === value ? "border-brand-600 bg-brand-50 ring-2 ring-brand-200" : "border-stone-300 bg-white"
              }`}
            >
              <span className="block text-sm font-semibold">{title}</span>
              <span className="block truncate text-xs text-stone-500">{sub}</span>
            </button>
          ))}
        </div>
        <input type="hidden" name="direction" value={direction} />
      </fieldset>

      {/* ── Destination ── */}
      <fieldset>
        <legend className="label">{direction === "FROM_CAMPUS" ? "Where to?" : "Coming back from?"}</legend>

        {destination && !searching ? (
          <div className="flex items-center justify-between rounded-xl border border-brand-600 bg-brand-50 px-3 py-2.5">
            <span className="text-sm font-medium">
              {destination.kind === "hotspot" ? `${destination.hotspot.icon} ${destination.hotspot.name}` : `📍 ${destination.place.address || destination.place.publicName}`}
            </span>
            {!placeLocked && (
              <button type="button" onClick={() => setDestination(null)} className="text-sm font-semibold text-brand-600">
                Change
              </button>
            )}
          </div>
        ) : searching ? (
          <div className="space-y-2">
            <PlaceSearch
              onSelect={(place) => {
                setDestination({ kind: "place", place });
                setSearching(false);
              }}
            />
            <button type="button" onClick={() => setSearching(false)} className="text-sm text-stone-600 underline">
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
                className="rounded-full border border-stone-300 bg-white px-3 py-1.5 text-sm hover:border-brand-400"
              >
                {h.icon} {h.name}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setSearching(true)}
              className="rounded-full border border-dashed border-brand-400 px-3 py-1.5 text-sm font-semibold text-brand-600"
            >
              🔎 Somewhere else…
            </button>
          </div>
        )}

        {destination?.kind === "hotspot" && destination.hotspot.servedByShuttle && (
          <p className="mt-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">
            💡 A free campus shuttle goes here.
          </p>
        )}
        {destination?.kind === "place" && (
          <p className="hint">Others see &ldquo;{destination.place.publicName}&rdquo;. Only you see the full address.</p>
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
            <label className="text-xs font-medium text-stone-600" htmlFor="earliest">Earliest</label>
            <input id="earliest" name="earliest" type="time" step={900} min="00:00" required defaultValue={initial?.earliest} className="input" />
          </div>
          <div>
            <label className="text-xs font-medium text-stone-600" htmlFor="latest">Latest</label>
            <input id="latest" name="latest" type="time" step={900} min="00:00" required defaultValue={initial?.latest} className="input" />
          </div>
        </div>
        <p className="hint">Up to 6 hours. Wider means more matches.</p>
      </fieldset>

      {/* ── Who & what ── */}
      <fieldset className="grid grid-cols-3 gap-3">
        <legend className="label col-span-3">Who and what&apos;s coming?</legend>
        <div>
          <label className="text-xs font-medium text-stone-600" htmlFor="partySize">People</label>
          <select id="partySize" name="partySize" defaultValue={String(initial?.partySize ?? 1)} className="input">
            {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>
        <div>
          <label className="text-xs font-medium text-stone-600" htmlFor="largeBags">Big suitcases</label>
          <select id="largeBags" name="largeBags" defaultValue={String(initial?.largeBags ?? 0)} className="input">
            {[0, 1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>
        <div>
          <label className="text-xs font-medium text-stone-600" htmlFor="smallBags">Backpacks</label>
          <select id="smallBags" name="smallBags" defaultValue={String(initial?.smallBags ?? 0)} className="input">
            {[0, 1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>
        <p className="hint col-span-3">&ldquo;People&rdquo; includes you.</p>
      </fieldset>

      {/* ── Flight (airports only) ── */}
      {isAirport && (
        <fieldset className="grid grid-cols-2 gap-3">
          <legend className="label col-span-2">
            Flight <span className="font-normal text-stone-400">(optional)</span>
          </legend>
          <div>
            <label className="text-xs font-medium text-stone-600" htmlFor="flightNumber">Flight number</label>
            <input id="flightNumber" name="flightNumber" maxLength={10} placeholder="UA 1520" defaultValue={initial?.flightNumber} className="input" />
          </div>
          <div>
            <label className="text-xs font-medium text-stone-600" htmlFor="flightTime">
              {direction === "FROM_CAMPUS" ? "Departs" : "Lands"}
            </label>
            <input id="flightTime" name="flightTime" type="datetime-local" defaultValue={initial?.flightTime} className="input" />
          </div>
          {terminals.length > 0 && (
            <div className="col-span-2">
              <label className="text-xs font-medium text-stone-600" htmlFor="airportTerminal">
                {direction === "FROM_CAMPUS" ? "Drop-off terminal" : "Arriving at terminal"}
              </label>
              {/* key: reset the choice if the airport changes */}
              <select key={destination?.kind === "hotspot" ? destination.hotspot.id : ""} id="airportTerminal" name="airportTerminal" defaultValue={initial?.airportTerminal ?? ""} className="input">
                <option value="">Not sure yet</option>
                {terminals.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
          )}
          <p className="hint col-span-2">
            Only you see the flight number. Others see the time and terminal.
          </p>
        </fieldset>
      )}

      {/* ── Where on campus (private) ── */}
      {campusSpots.length > 0 && (
        <fieldset className="space-y-2">
          <legend className="label">
            {direction === "FROM_CAMPUS" ? "Meeting spot on campus" : "Drop-off spot on campus"}{" "}
            <span className="font-normal text-stone-400">(optional)</span>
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
          {/* Where exactly to stand at the chosen landmark. */}
          {(() => {
            const chosen = campusSpots.find((s) => s.id === campusSpotId);
            return chosen?.meetNote ? (
              <p className="rounded-xl bg-stone-50 p-2 text-xs text-stone-600">
                📍 {chosen.meetNote}
                {chosen.street && <> The car picks you up on <strong>{chosen.street}</strong>.</>}
              </p>
            ) : null;
          })()}
          {campusSpotId && (
            <input
              name="campusSpotNote"
              maxLength={80}
              required={campusSpotId === "other"}
              defaultValue={initial?.campusSpotNote}
              placeholder={campusSpotId === "other" ? "e.g. outside Lantana Hall" : "e.g. by the bike racks (optional)"}
              className="input"
              aria-label="Campus spot details"
            />
          )}
          <p className="hint">🔒 Only your pool sees this spot. Pick a public place, not your room.</p>
        </fieldset>
      )}

      {/* ── Extras ── */}
      <div>
        <label className="label" htmlFor="fareEstimate">
          Fare estimate for the whole car <span className="font-normal text-stone-400">(optional)</span>
        </label>
        <div className="relative">
          <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-stone-500">$</span>
          <input id="fareEstimate" name="fareEstimate" inputMode="decimal" placeholder="e.g. 65" defaultValue={initial?.fareEstimate} className="input pl-7" />
        </div>
        <p className="hint">Check Uber or Lyft. Leave blank for a rough estimate.</p>
      </div>

      <div>
        <label className="label" htmlFor="notes">
          Notes <span className="font-normal text-stone-400">(optional)</span>
        </label>
        <textarea id="notes" name="notes" rows={2} maxLength={300} className="input" placeholder="e.g. Flexible by 30 min, quiet ride preferred" defaultValue={initial?.notes} />
        <p className="hint">Every student at your school sees this. No phone numbers or addresses.</p>
      </div>

      {/* These fields aren't shown for non-airport trips but the server expects them. */}
      {!isAirport && (
        <>
          <input type="hidden" name="flightNumber" value="" />
          <input type="hidden" name="flightTime" value="" />
        </>
      )}

      {/* ── Same-gender ride (optional) ── */}
      <div className="rounded-xl bg-stone-50 p-3">
        {sameGenderLabel ? (
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="sameGenderOnly" defaultChecked={initial?.sameGenderOnly} className="mt-0.5" />
            <span>Only ride with other {sameGenderLabel}</span>
          </label>
        ) : (
          <p className="text-xs text-stone-500">
            Want a same-gender ride? Add your gender (private) in your <a href="/profile" className="text-brand-600 underline">profile</a>.
          </p>
        )}
      </div>

      {/* ── Paying (from the profile) ── */}
      <div className="space-y-2 rounded-xl bg-stone-50 p-3 text-sm">
        {payApps.length === 0 ? (
          <p className="text-red-700">
            Before posting, add how you&apos;ll pay your share in your <a href="/profile#pay" className="font-semibold underline">profile</a>.
          </p>
        ) : (
          <p className="text-stone-700">
            Paying with: <strong>{payAppsText}</strong>{" "}
            <a href="/profile#pay" className="text-xs text-brand-600 underline">change</a>
          </p>
        )}
        {payApps.includes("UBER") ? (
          <label className="flex items-start gap-2">
            <input type="checkbox" name="appSplitOnly" defaultChecked={initial?.appSplitOnly} className="mt-0.5" />
            <span>
              Only ride with people splitting in the Uber app
              <span className="block text-xs text-stone-500">
                Uber charges everyone&apos;s share, so nobody has to pay you back. Fewer matches, and Lyft-only riders
                won&apos;t match.
              </span>
            </span>
          </label>
        ) : (
          payApps.length > 0 && (
            <p className="text-xs text-stone-500">
              Have the Uber app? Add it in your profile to split the fare in Uber.
            </p>
          )
        )}
      </div>

      {state?.error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}

      <button type="submit" disabled={pending || !destination} className="btn-primary w-full">
        {pending ? (editing ? "Saving…" : "Posting…") : !destination ? "Choose a destination first" : editing ? "Save changes" : "Post trip"}
      </button>
    </form>
  );
}
