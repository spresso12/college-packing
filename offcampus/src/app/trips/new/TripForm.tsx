"use client";

import { startTransition, useActionState, useCallback, useEffect, useRef, useState } from "react";
import type { HotspotCategory } from "@prisma/client";
import { checkRides, createTrip, type RideOption, type TripFormState } from "./actions";
import { updateTrip } from "../[id]/actions";
import { PlaceSearch } from "./PlaceSearch";
import type { PlaceResult } from "@/lib/geocode";
import { MAX_PARTY } from "@/lib/vehicle";
import { CircleCheck, Lock, MapPin, Search, Users } from "lucide-react";
import { Ico, CategoryIcon } from "@/components/icons";
import { RequestNoteField } from "@/components/RequestNoteField";
import { FIND_EACH_OTHER, mapSearchUrl } from "@/lib/meetup";

export type HotspotOption = {
  id: string;
  name: string;
  address: string | null; // exact street address, e.g. "221 University Ave, Palo Alto, CA 94301"
  category: HotspotCategory;
  servedByShuttle: boolean;
  terminals: string[]; // airports only, e.g. ["Terminal 1", "International"]
  // Coming back: the exact spot riders meet at this place, e.g. "Trader Joe's front door".
  pickupSpot: { name: string; note: string | null; map: string | null } | null;
  // Airports, coming back: the exact sign to meet at, per terminal.
  terminalSpots: Record<string, { spot: string; note: string; map: string }>;
  lat: number;
  lng: number;
};

/** A campus meeting spot: a landmark, where exactly to stand, and the street it's on. */
export type CampusSpotOption = { id: string; name: string; meetNote: string | null; street: string | null };

type Destination =
  | { kind: "hotspot"; hotspot: HotspotOption }
  | { kind: "place"; place: PlaceResult }
  | null;

type Props = {
  hotspots: HotspotOption[];
  campusSpots: CampusSpotOption[];
  campusLabel: string;
  // Women-only rides: only women see the box (gender is private, in the profile).
  canWomenOnly: boolean;
  hasGender: boolean;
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
  /** "Good news, Maya!" */
  firstName?: string | null;
  // "No thanks, post my own ride" was already tapped (restoring a draft).
  initialPostOwn?: boolean;
  // Called with everything filled in so far after every change (null = clear),
  // so NewTripForm can keep it when you switch tabs.
  onValues?: (values: TripDraft | null) => void;
};

/** What's filled in so far, saved while you switch tabs (see NewTripForm). */
export type TripDraft = TripFormValues & { hotspotId?: string; postOwn?: boolean };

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
  airportTerminal?: string;
  campusSpotId?: string; // a spot id, or "other"
  campusSpotNote?: string;
  notes?: string;
  sameGenderOnly?: boolean;
  appSplitOnly?: boolean;
  wantsXl?: boolean;
};

export function TripForm({
  hotspots, campusSpots, campusLabel, canWomenOnly, hasGender, payApps, payAppsText, today, maxDate, initialHotspotId, initial, editTripId, placeLocked, firstName,
  initialPostOwn, onValues,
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
  // "" = flexible (decide with the group later), "other" = type it
  const [campusSpotId, setCampusSpotId] = useState(initial?.campusSpotId ?? "");

  const isAirport = destination?.kind === "hotspot" && destination.hotspot.category === "AIRPORT";
  const terminals = destination?.kind === "hotspot" ? destination.hotspot.terminals : [];
  const placeLabel =
    destination?.kind === "hotspot" ? destination.hotspot.name : destination?.kind === "place" ? destination.place.publicName : "…";

  // ── Is anyone already going my way? ──
  // New trips only: as soon as where + when are filled in, we look for rides
  // you could join (nothing is saved). If there are some, you can join one
  // right here. If not, the rest of the form opens so you can post yours.
  const formRef = useRef<HTMLFormElement>(null);
  const [changes, setChanges] = useState(0); // bumps on every edit, to re-check
  const [rides, setRides] = useState<{ ready: boolean; options: RideOption[]; problem?: string } | null>(null);
  const [checking, setChecking] = useState(false);
  const [postOwn, setPostOwn] = useState(initialPostOwn ?? false); // "No thanks, post my own ride"
  // Your terminal (airports): starts over when you pick another airport.
  const [terminal, setTerminal] = useState(initial?.airportTerminal ?? "");
  const destinationId = destination?.kind === "hotspot" ? destination.hotspot.id : "";
  const [terminalFor, setTerminalFor] = useState(destinationId);
  if (terminalFor !== destinationId) {
    setTerminalFor(destinationId);
    setTerminal("");
  }
  useEffect(() => {
    if (editing || !destination || !formRef.current) return;
    const form = formRef.current;
    let cancelled = false;
    // Wait until typing pauses, so we don't check on every keystroke.
    const timer = setTimeout(async () => {
      setChecking(true);
      try {
        const result = await checkRides(new FormData(form));
        if (!cancelled) setRides(result);
      } catch {
        if (!cancelled) setRides(null);
      } finally {
        if (!cancelled) setChecking(false);
      }
    }, 500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [editing, destination, direction, changes]);

  // Hand what's filled in so far to onValues after every change.
  useEffect(() => {
    if (!onValues || !formRef.current) return;
    const f = new FormData(formRef.current);
    const text = (key: string) => {
      const v = f.get(key);
      return typeof v === "string" && v !== "" ? v : undefined;
    };
    const num = (key: string) => (text(key) === undefined ? undefined : Number(text(key)));
    onValues({
      direction,
      hotspotId: destination?.kind === "hotspot" ? destination.hotspot.id : undefined,
      place: destination?.kind === "place" ? destination.place : undefined,
      date: text("date"),
      earliest: text("earliest"),
      latest: text("latest"),
      partySize: num("partySize"),
      largeBags: num("largeBags"),
      smallBags: num("smallBags"),
      airportTerminal: terminal || undefined,
      campusSpotId,
      campusSpotNote: text("campusSpotNote"),
      notes: text("notes"),
      sameGenderOnly: f.has("sameGenderOnly"),
      appSplitOnly: f.has("appSplitOnly"),
      postOwn,
    });
  }, [onValues, changes, direction, destination, terminal, campusSpotId, postOwn]);

  const found = rides?.ready ? rides.options : [];
  // The rest of the form (bags, terminal, notes...): always when editing;
  // when posting, once we know there's no ride to join (or you chose your own).
  const showDetails = editing || postOwn || (rides?.ready === true && found.length === 0);

  // Submit by hand so React doesn't clear the form if the server finds a problem.
  // The button you tapped says what to do: post your ride, or join one.
  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const button = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    data.set("intent", button?.value || "post");
    onValues?.(null); // sent: forget the saved draft (it's saved again if you edit after an error)
    startTransition(() => formAction(data));
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} onChange={() => setChanges((n) => n + 1)} className="space-y-6">
      {editTripId && <input type="hidden" name="tripId" value={editTripId} />}
      {placeLocked && (
        <p className="rounded-xl bg-stone-50 p-3 text-sm text-stone-600">
          <Ico as={Lock} className="mr-1" />You&apos;re in a pool, so the destination is locked. Other changes must still fit your pool, and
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
              <span className="block truncate text-sm text-stone-600">{sub}</span>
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
              {destination.kind === "hotspot" ? (
                <>
                  <CategoryIcon category={destination.hotspot.category} className="mr-1" />{destination.hotspot.name}
                  {destination.hotspot.address && (
                    <span className="mt-0.5 block font-normal text-stone-600">{destination.hotspot.address}</span>
                  )}
                </>
              ) : (
                <><Ico as={MapPin} className="mr-1" />{destination.place.address || destination.place.publicName}</>
              )}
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
            {/* Just the names here. The exact street address shows once you
                pick one (in the box above), so this list stays short. */}
            {hotspots.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => setDestination({ kind: "hotspot", hotspot: h })}
                className="rounded-full border border-stone-300 bg-white px-3 py-1.5 text-sm hover:border-brand-400"
              >
                <CategoryIcon category={h.category} className="mr-1" />{h.name}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setSearching(true)}
              className="rounded-full border border-dashed border-brand-400 px-3 py-1.5 text-sm font-semibold text-brand-600"
            >
              <Ico as={Search} className="mr-1" />Somewhere else…
            </button>
          </div>
        )}

        {/* Coming back: the one exact spot everyone meets at this place. */}
        {direction === "TO_CAMPUS" && destination?.kind === "hotspot" && destination.hotspot.pickupSpot && (
          <div className="mt-2 rounded-xl border border-stone-200 bg-stone-50 p-3 text-sm">
            <p className="font-semibold text-stone-900">
              <Ico as={MapPin} className="mr-1" />Meet at: {destination.hotspot.pickupSpot.name}
            </p>
            {destination.hotspot.pickupSpot.note && <p className="mt-0.5 text-stone-700">{destination.hotspot.pickupSpot.note}</p>}
            <p className="mt-1 text-stone-600">{FIND_EACH_OTHER}</p>
            {destination.hotspot.pickupSpot.map && (
              <a href={mapSearchUrl(destination.hotspot.pickupSpot.map)} target="_blank" rel="noreferrer" className="mt-1 inline-block font-semibold text-brand-600 underline">
                Open in Maps ↗
              </a>
            )}
          </div>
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

      {/* ── Terminal (airports with terminals only) ──
          Right under the airport, and required both ways. Leaving campus
          it's your drop-off. Coming back it's where you all meet, so you
          only match riders at the same terminal. */}
      {isAirport && terminals.length > 0 && (
        <div>
          <label className="label" htmlFor="airportTerminal">
            {direction === "FROM_CAMPUS" ? "Which terminal are you flying from?" : "Which terminal are you leaving from?"}
          </label>
          <select
            id="airportTerminal"
            name="airportTerminal"
            value={terminal}
            onChange={(e) => setTerminal(e.target.value)}
            required
            className="input"
          >
            <option value="" disabled>Choose a terminal</option>
            {terminals.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          {direction === "TO_CAMPUS" && !(terminal && destination?.kind === "hotspot" && destination.hotspot.terminalSpots[terminal]) && (
            <p className="hint">You&apos;ll meet the others at this terminal, so you only see riders leaving from there too.</p>
          )}
          {/* The exact sign everyone at this terminal meets at. */}
          {direction === "TO_CAMPUS" && terminal && destination?.kind === "hotspot" && destination.hotspot.terminalSpots[terminal] && (
            <div className="mt-2 rounded-xl border border-stone-200 bg-stone-50 p-3 text-sm">
              <p className="font-semibold text-stone-900">
                <Ico as={MapPin} className="mr-1" />Meet at: {destination.hotspot.terminalSpots[terminal].spot}
              </p>
              <p className="mt-0.5 text-stone-700">{destination.hotspot.terminalSpots[terminal].note}</p>
              <p className="mt-1 text-stone-600">{FIND_EACH_OTHER}</p>
              <p className="mt-1 text-stone-600">You only see riders leaving from {terminal} too.</p>
            </div>
          )}
        </div>
      )}

      {/* ── When ── */}
      <fieldset className="space-y-3">
        {/* The question depends on the trip, so nobody thinks they'd wait at
            the airport overnight: coming back, it's the day you land and when
            you're ready to go (bags in hand). */}
        <legend className="label">
          {direction === "FROM_CAMPUS"
            ? "When do you want to leave campus?"
            : isAirport
              ? "When will you be ready to leave the airport?"
              : `When do you want to head back to ${campusLabel}?`}
        </legend>
        {/* Leaving campus: the time is when you MEET, not when a car comes. */}
        {direction === "FROM_CAMPUS" && (
          <p className="rounded-xl border border-stone-200 bg-white p-3 text-sm text-stone-800">
            <strong>Please note:</strong> this is when you&apos;ll meet your group at the meeting spot on campus. Once everyone is
            there, one of you calls an Uber or Lyft.
          </p>
        )}
        {direction === "TO_CAMPUS" && isAirport && (
          <p className="hint -mt-1">The day you land, and the time range you&apos;ll be off the plane with your bags.</p>
        )}
        <input name="date" type="date" required min={today} max={maxDate} defaultValue={initial?.date} className="input" aria-label={direction === "TO_CAMPUS" && isAirport ? "Day you land" : "Date"} />
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-sm font-medium text-stone-600" htmlFor="earliest">Earliest</label>
            <input id="earliest" name="earliest" type="time" step={900} min="00:00" required defaultValue={initial?.earliest} className="input" />
          </div>
          <div>
            <label className="text-sm font-medium text-stone-600" htmlFor="latest">Latest</label>
            <input id="latest" name="latest" type="time" step={900} min="00:00" required defaultValue={initial?.latest} className="input" />
          </div>
        </div>
        <p className="hint">Up to 6 hours. Wider means more matches.</p>
      </fieldset>

      {/* ── Who & what ──
          The number boxes are narrow (w-24) so the dropdown arrow sits right
          next to the number instead of far off on the right. */}
      <fieldset className="grid grid-cols-3 gap-3">
        <legend className="label col-span-3">Who and what&apos;s coming?</legend>
        <div>
          <label className="text-sm font-medium text-stone-600" htmlFor="partySize">People</label>
          <select id="partySize" name="partySize" defaultValue={String(initial?.partySize ?? 1)} className="input w-24">
            {Array.from({ length: MAX_PARTY }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>
        <div>
          <label className="text-sm font-medium text-stone-600" htmlFor="largeBags">Big suitcases</label>
          <select id="largeBags" name="largeBags" defaultValue={String(initial?.largeBags ?? 0)} className="input w-24">
            {[0, 1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>
        <div>
          <label className="text-sm font-medium text-stone-600" htmlFor="smallBags">Backpacks</label>
          <select id="smallBags" name="smallBags" defaultValue={String(initial?.smallBags ?? 0)} className="input w-24">
            {[0, 1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>
        <p className="hint col-span-3">&ldquo;People&rdquo; includes you.</p>
      </fieldset>


      {/* No place picked yet: say what happens next, so the form doesn't just
          seem to stop here. (The meeting spot and Post button come after.) */}
      {!editing && !destination && (
        <p className="rounded-xl bg-stone-50 p-3 text-sm text-stone-700">
          Complete the above to see if there&apos;s a match.
        </p>
      )}

      {/* ── Rides already going your way (new trips only) ── */}
      {!editing && destination && (
        <section aria-live="polite" className="space-y-3">
          {!rides?.ready ? (
            <p className={`rounded-xl p-3 text-sm ${!checking && rides?.problem ? "bg-amber-50 text-amber-900" : "bg-stone-50 text-stone-600"}`}>
              {/* What still needs fixing before we can look (the same check as posting). */}
              {checking
                ? "Looking for rides going your way…"
                : rides?.problem
                  ? `To see rides going your way: ${rides.problem}`
                  : "Fill in when you can leave to see rides going your way."}
            </p>
          ) : found.length > 0 ? (
            <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
              <div>
                <p className="font-semibold text-emerald-800">
                  <Ico as={CircleCheck} className="mr-1" />
                  Good news{firstName ? `, ${firstName}` : ""}!
                </p>
                <h2 className="text-lg font-bold text-stone-900">
                  {found.length === 1 ? "There's already a ride." : `There are already ${found.length} rides.`} Would you like to join?
                </h2>
              </div>
              {/* How it works, said calmly before they join (it's not a warning). */}
              <p className="rounded-xl border border-stone-200 bg-white p-3 text-sm text-stone-800">
                <strong>Please note:</strong> if you join, you&apos;ll meet the group at their meeting spot at the leave time.
                Once everyone is there, one of you calls an Uber or Lyft.
              </p>
              <ul className="space-y-2">
                {found.map((r) => (
                  <li key={r.kind + r.id} className="rounded-xl border border-stone-200 bg-white p-3">
                    <p className="font-semibold text-stone-900">{r.from} → {r.to}</p>
                    {/* Matches can be a few blocks apart: say so before anyone joins. */}
                    {!r.sameStop && destination && (
                      <p className="mt-0.5">
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
                          A few blocks from yours: {destination.kind === "hotspot" ? destination.hotspot.name : destination.place.publicName}
                        </span>
                      </p>
                    )}
                    <p className="text-sm text-stone-700">
                      <Ico as={Users} className="mr-1" />
                      {r.riders} {r.riders === 1 ? "person" : "people"} ({r.people.map((p) => `${p.name}, Reliability score: ${p.score === null ? "New rider" : `${p.score}/100`}`).join("; ")})
                    </p>
                    <p className="text-sm font-semibold text-stone-900">{r.when}</p>
                    <p className="text-sm text-stone-700">
                      <Ico as={MapPin} className="mr-1" />
                      {direction === "FROM_CAMPUS" ? "Meeting spot:" : "From"} {r.leavingFrom}
                    </p>
                    {/* Their own words, e.g. "I can only leave at 3:30". */}
                    {r.notes.map((n) => (
                      <p key={n.name + n.text} className="mt-1 rounded-lg bg-stone-50 px-2 py-1 text-sm text-stone-800">
                        <span className="font-semibold">{n.name}:</span> &ldquo;{n.text}&rdquo;
                      </p>
                    ))}
                    {r.terminals.length > 0 && (
                      <p className="text-sm text-stone-700">
                        {r.terminals.join(" & ")}
                        {terminal && !r.terminals.includes(terminal) && (
                          <span className="ml-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
                            Different terminal from yours ({terminal})
                          </span>
                        )}
                      </p>
                    )}
                    <div className="mt-2 flex justify-end">
                      <button type="submit" name="intent" value={`join:${r.kind}:${r.id}`} disabled={pending} className="btn-primary px-4 py-2">
                        {pending ? "…" : "Join this ride"}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
              <RequestNoteField />
              <p className="text-sm text-stone-600">They&apos;ll get your request (and your note) and can accept or decline.</p>
              {!postOwn && (
                <button type="button" onClick={() => setPostOwn(true)} className="text-sm font-semibold text-brand-600 underline">
                  No thanks, post my own ride
                </button>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-stone-200 bg-stone-50 p-4">
              <p className="text-lg font-bold text-stone-900">No existing rides yet.</p>
              <p className="text-sm text-stone-700">Be the first: add a few details below and post yours. We&apos;ll tell you when someone joins.</p>
            </div>
          )}
        </section>
      )}

      {/* ── The rest: only once you're posting your own ride ── */}
      <div className={showDetails ? "space-y-6" : "hidden"}>


      {/* ── Where on campus (private) ── */}
      {campusSpots.length > 0 && (
        <fieldset className="space-y-2">
          <legend className="label">
            {direction === "FROM_CAMPUS" ? "Meeting spot on campus" : "Drop-off spot on campus"}{" "}
            <span className="font-normal text-stone-600">(optional)</span>
          </legend>
          <select
            name="campusSpotId"
            value={campusSpotId}
            onChange={(e) => setCampusSpotId(e.target.value)}
            className="input"
            aria-label="Campus spot"
          >
            <option value="">Flexible</option>
            {campusSpots.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            <option value="other">Somewhere else on campus…</option>
          </select>
          {/* Where exactly to stand at the chosen landmark. */}
          {(() => {
            const chosen = campusSpots.find((s) => s.id === campusSpotId);
            return chosen?.meetNote ? (
              <div className="space-y-1 rounded-xl bg-stone-50 p-2 text-sm text-stone-600">
                <p><Ico as={MapPin} className="mr-1" />{chosen.meetNote}</p>
                <p>{FIND_EACH_OTHER}</p>
              </div>
            ) : null;
          })()}
          {/* Only "Somewhere else on campus" needs words: the listed spots already say where to stand. */}
          {campusSpotId === "other" && (
            <input
              name="campusSpotNote"
              maxLength={80}
              required
              defaultValue={initial?.campusSpotNote}
              placeholder="e.g. outside Lantana Hall"
              className="input"
              aria-label="Where on campus"
            />
          )}
          <p className="hint"><Ico as={Lock} className="mr-1" />Only your pool sees this spot. Pick a public place, not your room.</p>
        </fieldset>
      )}


      <div>
        <label className="label" htmlFor="notes">
          Notes <span className="font-normal text-stone-600">(optional)</span>
        </label>
        <textarea id="notes" name="notes" rows={2} maxLength={300} className="input" placeholder="e.g. Flexible by 30 min, quiet ride preferred" defaultValue={initial?.notes} />
        <p className="hint">No phone numbers or addresses.</p>
      </div>

      {/* ── Women-only ride (optional, women only) ── */}
      {canWomenOnly ? (
        <div className="rounded-xl bg-stone-50 p-3">
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="sameGenderOnly" defaultChecked={initial?.sameGenderOnly} className="mt-0.5" />
            <span>Women only: only ride with other women</span>
          </label>
        </div>
      ) : (
        !hasGender && (
          <p className="rounded-xl bg-stone-50 p-3 text-sm text-stone-600">
            Want a women-only ride? Add your gender (private) in your <a href="/profile" className="text-brand-600 underline">profile</a>.
          </p>
        )
      )}

      {/* ── Paying (from the profile) ── */}
      <div className="space-y-2 rounded-xl bg-stone-50 p-3 text-sm">
        {payApps.length === 0 ? (
          <p className="text-red-700">
            Before posting, add how you&apos;ll pay your share in your <a href="/profile#pay" className="font-semibold underline">profile</a>.
          </p>
        ) : (
          <p className="text-stone-700">
            Apps you can pay with: <strong>{payAppsText}</strong>{" "}
            <a href="/profile#pay" className="text-sm text-brand-600 underline">change</a>
          </p>
        )}
        {payApps.includes("UBER") ? (
          <label className="flex items-start gap-2">
            <input type="checkbox" name="appSplitOnly" defaultChecked={initial?.appSplitOnly} className="mt-0.5" />
            <span>
              Only ride with people splitting in the Uber app
              <span className="block text-sm text-stone-600">
                Uber charges everyone&apos;s share, so nobody has to pay you back. Fewer matches: riders without
                Uber won&apos;t match.
              </span>
            </span>
          </label>
        ) : (
          payApps.length > 0 && (
            <p className="text-sm text-stone-600">
              Have the Uber app? Add it in your profile to split the fare in Uber.
            </p>
          )
        )}
      </div>

      <button type="submit" name="intent" value="post" disabled={pending || !destination} className="btn-primary w-full">
        {pending ? (editing ? "Saving…" : "Posting…") : !destination ? "Choose a destination first" : editing ? "Save changes" : "Post my ride"}
      </button>
      </div>

      {state?.error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
    </form>
  );
}

// ── New ride form that remembers what you typed ──
// If you switch to another tab (My trips, Messages) and come back, the form
// is filled in the way you left it. It's kept in this browser tab only
// (sessionStorage), for up to DRAFT_HOURS, and forgotten once you post.
const DRAFT_KEY = "oc-new-ride-draft";
const DRAFT_HOURS = 12;

export function NewTripForm({ restoreDraft, ...props }: Props & { restoreDraft: boolean }) {
  const [draft, setDraft] = useState<TripDraft | null>(null);
  const [ready, setReady] = useState(false); // checked for a saved draft yet?

  useEffect(() => {
    try {
      const raw = restoreDraft ? sessionStorage.getItem(DRAFT_KEY) : null;
      const saved = raw ? (JSON.parse(raw) as TripDraft & { savedAt: number }) : null;
      if (saved && Date.now() - saved.savedAt < DRAFT_HOURS * 3600_000) {
        const { savedAt: _savedAt, ...values } = saved;
        // A day that's already over starts fresh (the times went with it).
        if (values.date && values.date < props.today) {
          delete values.date;
          delete values.earliest;
          delete values.latest;
        }
        setDraft(values);
      }
    } catch {
      // Storage blocked or bad data: just start with an empty form.
    }
    setReady(true);
  }, [restoreDraft, props.today]);

  const save = useCallback((values: TripDraft | null) => {
    try {
      if (values) sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ ...values, savedAt: Date.now() }));
      else sessionStorage.removeItem(DRAFT_KEY);
    } catch {
      // Not saved: the form still works, it just won't be remembered.
    }
  }, []);

  // Drop empty values so they don't hide the form's own defaults.
  const restored = draft ? Object.fromEntries(Object.entries(draft).filter(([, v]) => v !== undefined)) : {};
  return (
    <TripForm
      // A new key starts the form over with the restored values.
      key={draft ? "restored" : "fresh"}
      {...props}
      initialHotspotId={draft?.hotspotId ?? props.initialHotspotId}
      initial={{ ...props.initial, ...restored }}
      initialPostOwn={draft?.postOwn}
      // Only save once we've looked for a saved draft, so it isn't overwritten first.
      onValues={ready ? save : undefined}
    />
  );
}
