"use client";

// "You're at San Francisco International Airport. Look for students heading
// back?" Shown at the top of Rides when you open the app at an airport.
// Only if you ALREADY allowed location (we never ask just for this), and you
// can hide it. Checked on your phone: your location isn't sent anywhere here.
import Link from "next/link";
import { useEffect, useState } from "react";
import { Plane, X } from "lucide-react";
import { getLocation, locationAllowed } from "@/lib/locate";
import { placeAt } from "@/lib/nearby";

type Airport = { name: string; lat: number; lng: number };

// "Not now" hides it for this long.
const HIDE_MS = 6 * 3600_000;
const HIDE_KEY = "oc-airport-prompt-hidden";

export function AirportPrompt({ airports, home }: { airports: Airport[]; home: string }) {
  const [at, setAt] = useState<Airport | null>(null);

  useEffect(() => {
    let hiddenUntil = 0;
    try {
      hiddenUntil = Number(localStorage.getItem(HIDE_KEY) ?? 0);
    } catch {}
    if (Date.now() < hiddenUntil || airports.length === 0) return;
    locationAllowed()
      .then((ok) => (ok ? getLocation() : null))
      .then((me) => me && setAt(placeAt(me, airports)))
      .catch(() => {});
  }, [airports]);

  if (!at) return null;

  function hide() {
    try {
      localStorage.setItem(HIDE_KEY, String(Date.now() + HIDE_MS));
    } catch {}
    setAt(null);
  }

  return (
    <section className="card relative space-y-3 border-brand-300 bg-brand-50/60">
      <button type="button" onClick={hide} aria-label="Hide" className="absolute right-3 top-3 p-1 text-stone-600">
        <X aria-hidden className="size-5" />
      </button>
      <p className="pr-8 font-semibold text-stone-900">
        <Plane aria-hidden strokeWidth={1.75} className="mr-1.5 inline size-5 align-[-4px] text-brand-700" />
        You&apos;re at {at.name}
      </p>
      <p className="text-stone-700">Look for students at the airport heading back to {home} right now?</p>
      <div className="grid grid-cols-2 gap-2">
        <Link href="/nearby" className="btn-primary">Search near me</Link>
        <button type="button" onClick={hide} className="btn-secondary">Not now</button>
      </div>
    </section>
  );
}
