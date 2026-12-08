"use client";

import { useEffect, useRef, useState } from "react";
import type { PlaceResult } from "@/lib/geocode";

/**
 * A search box that suggests places as you type (via our /api/places route).
 * Calls `onSelect` when the student picks one.
 */
export function PlaceSearch({ onSelect }: { onSelect: (place: PlaceResult) => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PlaceResult[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);
  const latestRequest = useRef(0);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 3) {
      setResults([]);
      setStatus("idle");
      return;
    }
    // Wait until the student stops typing for 350ms before searching.
    const timer = setTimeout(async () => {
      const requestId = ++latestRequest.current;
      setStatus("loading");
      try {
        const res = await fetch("/api/places", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ q }),
        });
        const data = (await res.json()) as { results?: PlaceResult[]; error?: string };
        // Ignore answers to older searches that arrive late.
        if (requestId !== latestRequest.current) return;
        setResults(data.results ?? []);
        setMessage(data.error ?? null);
        setStatus(data.error ? "error" : "idle");
      } catch {
        if (requestId !== latestRequest.current) return;
        setStatus("error");
        setMessage("Search failed. Check your connection.");
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [query]);

  return (
    <div className="space-y-2">
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search a place, e.g. Pinnacles or Half Moon Bay"
        className="input"
        autoFocus
        aria-label="Search for a destination"
      />
      {status === "loading" && <p className="hint">Searching…</p>}
      {status === "error" && message && <p className="text-sm text-red-600">{message}</p>}
      {status === "idle" && query.trim().length >= 3 && results.length === 0 && (
        <p className="hint">No places found nearby. Try a different name.</p>
      )}
      {results.length > 0 && (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {results.map((place) => (
            <li key={`${place.lat},${place.lng},${place.publicName}`}>
              <button
                type="button"
                onClick={() => onSelect(place)}
                className="w-full px-3 py-2.5 text-left hover:bg-slate-50"
              >
                <span className="block text-sm font-medium">{place.address || place.publicName}</span>
                <span className="block text-xs text-slate-500">{Math.round(place.km)} km from campus</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="hint">Search results © OpenStreetMap contributors.</p>
    </div>
  );
}
