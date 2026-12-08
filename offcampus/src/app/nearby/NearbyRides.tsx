"use client";

// The "Near me" tab. Tap "Search near me": the phone asks permission, a radar
// animation runs while we look, then we show rides starting near you in the
// next few hours (at the airport: students heading back to campus).
// The location is sent once to find rides. It's never saved or shown to anyone.
import Link from "next/link";
import { useEffect, useState } from "react";
import { LocateFixed, MapPin } from "lucide-react";
import { findNearby, type NearbyItem } from "./actions";
import { getLocation, LocateError, locationAllowed } from "@/lib/locate";

type State =
  | { step: "idle" }
  | { step: "searching"; label: string }
  | { step: "done"; items: NearbyItem[]; hours: number }
  | { step: "error"; message: string };

// Searching takes at least this long, so the animation reads as "looking"
// instead of flashing by.
const MIN_SEARCH_MS = 2200;

const ERRORS = {
  denied: "Location is off for OffCampus. Turn it on in Settings (on iPhone: Settings → OffCampus → Location), then try again.",
  off: "Location Services are off on this device. Turn them on in Settings, then try again.",
  failed: "We couldn't find your location. Step outside or near a window and try again.",
};

export function NearbyRides() {
  const [state, setState] = useState<State>({ step: "idle" });

  async function search() {
    const started = Date.now();
    setState({ step: "searching", label: "Finding where you are…" });
    try {
      const me = await getLocation();
      setState({ step: "searching", label: "Looking for students near you…" });
      const result = await findNearby(me.lat, me.lng);
      // Let the radar finish its sweep before showing results.
      await new Promise((r) => setTimeout(r, Math.max(0, MIN_SEARCH_MS - (Date.now() - started))));
      setState(result.ok ? { step: "done", items: result.items, hours: result.hours } : { step: "error", message: result.error });
    } catch (e) {
      setState({ step: "error", message: e instanceof LocateError ? ERRORS[e.reason] : "Something went wrong. Try again." });
    }
  }

  // Already allowed location before? Search right away, no tap needed.
  useEffect(() => {
    locationAllowed().then((ok) => {
      if (ok) search();
    });
    // Only on first open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const searching = state.step === "searching";

  return (
    <section className="card space-y-4">
      <div className="flex flex-col items-center gap-3 pt-2 text-center">
        <Radar active={searching} />
        <p className="font-semibold text-stone-900" aria-live="polite">
          {searching ? state.label : state.step === "done" ? resultLine(state.items.length, state.hours) : "Ready when you are"}
        </p>
      </div>

      {state.step === "idle" && (
        <>
          <button type="button" onClick={search} className="btn-primary w-full gap-2 text-base">
            <LocateFixed aria-hidden strokeWidth={1.75} className="size-5" />
            Search near me
          </button>
          <p className="text-center text-sm text-stone-600">Your location is only used for this search. It&apos;s never saved or shown to anyone.</p>
        </>
      )}

      {state.step === "error" && (
        <>
          <p className="text-center text-stone-700">{state.message}</p>
          <button type="button" onClick={search} className="btn-secondary w-full">Try again</button>
        </>
      )}

      {state.step === "done" &&
        (state.items.length === 0 ? (
          <div className="space-y-3">
            <p className="text-center text-stone-700">Post your ride and we&apos;ll tell you when someone matches.</p>
            <div className="grid grid-cols-2 gap-2">
              <Link href="/trips/new" className="btn-primary">Post a trip</Link>
              <button type="button" onClick={search} className="btn-secondary">Search again</button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <ul className="divide-y divide-stone-100 rounded-xl border border-stone-200">
              {state.items.map((r) => (
                <li key={r.href}>
                  <Link href={r.href} className="block px-3 py-3 hover:bg-stone-50">
                    <span className="flex items-start justify-between gap-2">
                      <span className="font-semibold text-stone-900">{r.when}</span>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-sm font-semibold ring-1 ring-inset ${
                          r.isGroup ? "bg-brand-50 text-brand-800 ring-brand-200" : "bg-amber-50 text-amber-900 ring-amber-200"
                        }`}
                      >
                        {r.status}
                      </span>
                    </span>
                    <span className="block text-stone-900">{r.route}</span>
                    <span className="block text-sm text-stone-600">
                      {r.who} · <MapPin aria-hidden className="inline size-3.5 align-[-2px]" /> starts {r.distance}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <button type="button" onClick={search} className="w-full py-2 text-sm font-semibold text-brand-700">
              Search again
            </button>
          </div>
        ))}
    </section>
  );
}

function resultLine(count: number, hours: number) {
  if (count === 0) return `No one is leaving from near you in the next ${hours} hours`;
  return `${count} ride${count === 1 ? "" : "s"} leaving from near you in the next ${hours} hours`;
}

/**
 * A calm radar: a soft circle with you in the middle. While searching, a
 * sweep turns and rings ripple outward. (Still for people who turned on
 * "Reduce motion" in their phone settings.)
 */
function Radar({ active }: { active: boolean }) {
  return (
    <div aria-hidden className="relative size-40">
      {/* Rings */}
      <div className="absolute inset-0 rounded-full border border-brand-200 bg-brand-50/60" />
      <div className="absolute inset-[22%] rounded-full border border-brand-200" />
      <div className="absolute inset-[42%] rounded-full border border-brand-200" />
      {active && (
        <>
          {/* The turning sweep */}
          <div className="radar-sweep absolute inset-0 rounded-full" />
          {/* Ripples going out */}
          <div className="radar-ripple absolute inset-[38%] rounded-full border-2 border-brand-400" />
          <div className="radar-ripple absolute inset-[38%] rounded-full border-2 border-brand-400 [animation-delay:0.8s]" />
          <div className="radar-ripple absolute inset-[38%] rounded-full border-2 border-brand-400 [animation-delay:1.6s]" />
        </>
      )}
      {/* You, in the middle */}
      <div className="absolute inset-[38%] flex items-center justify-center rounded-full bg-brand-600 text-white shadow-md">
        <LocateFixed strokeWidth={2} className="size-5" />
      </div>
    </div>
  );
}
