"use client";

// "Students near you" on the ride board. Tap "Use my location": the phone
// asks permission, then we show rides starting near you in the next few hours
// (at the airport: students heading back to campus).
// The location is sent once to find rides. It's never saved or shown to anyone.
import Link from "next/link";
import { useEffect, useState } from "react";
import { LocateFixed, MapPin, Users } from "lucide-react";
import { findNearby, type NearbyItem } from "./nearby-actions";

type State =
  | { step: "idle" }
  | { step: "locating" }
  | { step: "done"; items: NearbyItem[]; hours: number }
  | { step: "error"; message: string };

export function NearbyRides() {
  const [state, setState] = useState<State>({ step: "idle" });

  function search() {
    if (!("geolocation" in navigator)) {
      setState({ step: "error", message: "This browser can't share your location." });
      return;
    }
    setState({ step: "locating" });
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const result = await findNearby(pos.coords.latitude, pos.coords.longitude);
          setState(result.ok ? { step: "done", items: result.items, hours: result.hours } : { step: "error", message: result.error });
        } catch {
          setState({ step: "error", message: "Something went wrong. Try again." });
        }
      },
      (err) =>
        setState({
          step: "error",
          message:
            err.code === err.PERMISSION_DENIED
              ? "Location is off for OffCampus. Turn it on in your phone or browser settings, then try again."
              : "We couldn't find your location. Try again.",
        }),
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 60_000 },
    );
  }

  // Already allowed location before? Search right away, no tap needed.
  useEffect(() => {
    navigator.permissions
      ?.query({ name: "geolocation" })
      .then((p) => {
        if (p.state === "granted") search();
      })
      .catch(() => {});
  }, []);

  return (
    <section className="card space-y-3">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700">
          <Users aria-hidden strokeWidth={1.75} className="size-5" />
        </span>
        <div className="min-w-0">
          <h2 className="section-title">Students near you</h2>
          <p className="text-stone-600">Rides leaving from where you are, soon. Great at the airport.</p>
        </div>
      </div>

      {state.step === "idle" && (
        <>
          <button type="button" onClick={search} className="btn-primary w-full gap-2">
            <LocateFixed aria-hidden strokeWidth={1.75} className="size-4" />
            Use my location
          </button>
          <p className="text-sm text-stone-600">Your location is only used to find rides. It&apos;s never saved or shown to anyone.</p>
        </>
      )}

      {state.step === "locating" && <p className="text-stone-600">Finding rides near you…</p>}

      {state.step === "error" && (
        <>
          <p className="text-stone-700">{state.message}</p>
          <button type="button" onClick={search} className="btn-secondary w-full">Try again</button>
        </>
      )}

      {state.step === "done" &&
        (state.items.length === 0 ? (
          <div className="space-y-3">
            <p className="text-stone-700">
              No one is leaving from near you in the next {state.hours} hours. Post your ride and we&apos;ll tell you when someone matches.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Link href="/trips/new" className="btn-primary">Post a trip</Link>
              <button type="button" onClick={search} className="btn-secondary">Search again</button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-stone-700">
              <strong>
                {state.items.length} ride{state.items.length === 1 ? "" : "s"}
              </strong>{" "}
              leaving from near you in the next {state.hours} hours:
            </p>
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
            <button type="button" onClick={search} className="w-full py-1 text-sm font-semibold text-brand-700">
              Search again
            </button>
          </div>
        ))}
    </section>
  );
}
