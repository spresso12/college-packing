"use client";

// The "Near me" tab (live). Out somewhere and heading back to campus? Pick how
// long you'll wait, tap "Start looking", and see other students close by who
// are looking right now too. The radar keeps sweeping while you look, and the
// list refreshes on its own. Rules and privacy: lib/nearby.ts.
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { CircleCheck, LocateFixed, UserPlus } from "lucide-react";
import { checkLooking, startLooking, stopLooking, type LiveState } from "./actions";
import { requestToJoin } from "@/app/pools/actions";
import { getLocation, LocateError, locationAllowed } from "@/lib/locate";
import { Avatar } from "@/components/Avatar";
import { Ico } from "@/components/icons";
import { DEFAULT_WAIT, WAIT_CHOICES } from "@/lib/nearby";

type Looking = Extract<LiveState, { looking: true }>;

// How often the list refreshes while you look.
const REFRESH_MS = 15_000;
// Starting takes at least this long, so the radar reads as "searching".
const MIN_START_MS = 1800;

const LOCATE_ERRORS = {
  denied: "Location is off for OffCampus. Turn it on in Settings (on iPhone: Settings → OffCampus → Location), then try again.",
  off: "Location Services are off on this device. Turn them on in Settings, then try again.",
  failed: "We couldn't find your location. Step outside or near a window and try again.",
};

export function NearbyRides({ home }: { home: string }) {
  const [wait, setWait] = useState<number>(DEFAULT_WAIT);
  const [party, setParty] = useState(1);
  const [live, setLive] = useState<Looking | null>(null);
  const [starting, setStarting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [, tick] = useState(0); // re-render every few seconds for the countdown
  const wasLooking = useRef(false);

  const apply = useCallback((s: LiveState) => {
    if (!s.ok) {
      setMessage(s.error);
      return;
    }
    if (s.looking) {
      setLive(s);
      wasLooking.current = true;
    } else {
      setLive(null);
      if (wasLooking.current) setMessage("Your wait time is over, so you're not shown to anyone now. Start again any time.");
      wasLooking.current = false;
    }
  }, []);

  // Coming back to the tab: are you still looking from before?
  useEffect(() => {
    checkLooking().then(apply).catch(() => {});
  }, [apply]);

  // While looking: refresh the list (with your newest location if allowed).
  useEffect(() => {
    if (!live || live.rideHref) return;
    const refresh = setInterval(async () => {
      const here = (await locationAllowed()) ? await getLocation().catch(() => null) : null;
      apply(await checkLooking(here?.lat, here?.lng).catch(() => ({ ok: false as const, error: "Couldn't refresh. Check your connection." })));
    }, REFRESH_MS);
    const clock = setInterval(() => tick((n) => n + 1), 5_000);
    return () => {
      clearInterval(refresh);
      clearInterval(clock);
    };
  }, [live, apply]);

  async function start(minutes = wait) {
    const began = Date.now();
    setStarting(true);
    setMessage(null);
    try {
      const me = await getLocation();
      const result = await startLooking(me.lat, me.lng, minutes, party);
      await new Promise((r) => setTimeout(r, Math.max(0, MIN_START_MS - (Date.now() - began))));
      apply(result);
    } catch (e) {
      setMessage(e instanceof LocateError ? LOCATE_ERRORS[e.reason] : "Something went wrong. Try again.");
    } finally {
      setStarting(false);
    }
  }

  async function stop() {
    wasLooking.current = false;
    apply(await stopLooking());
    setMessage("Stopped. Your location was deleted.");
  }

  const searching = starting || Boolean(live && !live.rideHref);
  const left = live ? Math.max(1, Math.ceil((live.expiresAt - Date.now()) / 60_000)) : 0;

  return (
    <section className="card space-y-4">
      <div className="flex flex-col items-center gap-3 pt-2 text-center">
        <Radar active={searching} />
        <div aria-live="polite">
          {starting ? (
            <p className="font-semibold text-stone-900">Finding where you are…</p>
          ) : live?.rideHref ? (
            <p className="font-semibold text-emerald-800">You&apos;re riding together</p>
          ) : live ? (
            <>
              <p className="font-semibold text-stone-900">Looking for students near you…</p>
              <p className="text-stone-600">
                Near {live.place} · <strong className="text-stone-900">{left} min left</strong>
              </p>
            </>
          ) : (
            <p className="font-semibold text-stone-900">Heading back to {home}?</p>
          )}
        </div>
      </div>

      {message && <p className="rounded-xl bg-stone-100 p-3 text-stone-800">{message}</p>}

      {/* ── Not looking yet: choose, then start ── */}
      {!live && (
        <>
          <Choice label="How long will you wait?" options={WAIT_CHOICES.map((m) => ({ value: m, text: `${m} min` }))} value={wait} onChange={setWait} />
          <Choice label="How many of you?" options={[1, 2, 3, 4].map((n) => ({ value: n, text: String(n) }))} value={party} onChange={setParty} />
          <button type="button" onClick={() => start()} disabled={starting} className="btn-primary w-full gap-2 text-base">
            <LocateFixed aria-hidden strokeWidth={1.75} className="size-5" />
            {starting ? "Starting…" : "Start looking"}
          </button>
          <p className="text-center text-sm text-stone-600">
            While you look, other students looking nearby see your first name and about how far away you are. Never your exact spot.
          </p>
        </>
      )}

      {/* ── Matched ── */}
      {live?.rideHref && (
        <Link href={live.rideHref} className="btn-primary w-full gap-2 text-base">
          <Ico as={CircleCheck} /> Open your ride
        </Link>
      )}

      {/* ── Someone asked to ride with you ── */}
      {live?.requests && (
        <Link href={live.requests.href} className="card flex items-center gap-3 border-amber-300 bg-amber-50 text-stone-900">
          <Ico as={UserPlus} className="text-amber-800" />
          <span className="flex-1">
            <strong>
              {live.requests.count} student{live.requests.count === 1 ? " wants" : "s want"} to ride with you.
            </strong>{" "}
            Tap to say yes.
          </span>
          <span aria-hidden>→</span>
        </Link>
      )}

      {/* ── Looking: who else is here ── */}
      {live && !live.rideHref && (
        <div className="space-y-3">
          {live.people.length === 0 ? (
            <p className="text-center text-stone-700">
              No one else nearby is looking yet. Keep this open: we check again every few seconds.
            </p>
          ) : (
            <ul className="divide-y divide-stone-100 rounded-xl border border-stone-200">
              {live.people.map((p) => (
                <li key={p.tripId} className="flex items-center gap-3 px-3 py-3">
                  <Avatar src={p.image} name={p.name} size={40} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-stone-900">{p.name}</p>
                    <p className="text-sm text-stone-600">
                      {p.people > 1 ? `${p.people} people · ` : ""}
                      {p.distance} · waits {p.minutesLeft} more min
                    </p>
                  </div>
                  {p.asked ? (
                    <span className="shrink-0 rounded-full bg-stone-100 px-3 py-1.5 text-sm font-semibold text-stone-700">Asked</span>
                  ) : (
                    <form action={requestToJoin} className="shrink-0">
                      <input type="hidden" name="myTripId" value={live.myTripId} />
                      <input type="hidden" name="targetTripId" value={p.tripId} />
                      <button type="submit" className="btn-primary px-3 py-2">Ride together</button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          )}

          <Choice
            label="Change how long you'll wait (from now)"
            options={WAIT_CHOICES.map((m) => ({ value: m, text: `${m} min` }))}
            value={null}
            onChange={(m) => {
              setWait(m);
              start(m);
            }}
          />
          <button type="button" onClick={stop} className="btn-secondary w-full">Stop looking</button>
        </div>
      )}
    </section>
  );
}

/** A row of big, easy buttons (one is picked). */
function Choice({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: number; text: string }[];
  value: number | null;
  onChange: (v: number) => void;
}) {
  return (
    <fieldset>
      <legend className="label">{label}</legend>
      <div className="grid grid-cols-4 gap-2">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => onChange(o.value)}
            className={`rounded-xl border px-2 py-2.5 font-semibold transition ${
              value === o.value ? "border-brand-600 bg-brand-600 text-white" : "border-stone-300 bg-white text-stone-800 hover:bg-stone-50"
            }`}
          >
            {o.text}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * A calm radar: a soft circle with you in the middle. While searching, a
 * sweep turns and rings ripple outward. (Still for people who turned on
 * "Reduce motion" in their phone settings.)
 */
function Radar({ active }: { active: boolean }) {
  return (
    <div aria-hidden className="relative size-40">
      <div className="absolute inset-0 rounded-full border border-brand-200 bg-brand-50/60" />
      <div className="absolute inset-[22%] rounded-full border border-brand-200" />
      <div className="absolute inset-[42%] rounded-full border border-brand-200" />
      {active && (
        <>
          <div className="radar-sweep absolute inset-0 rounded-full" />
          <div className="radar-ripple absolute inset-[38%] rounded-full border-2 border-brand-400" />
          <div className="radar-ripple absolute inset-[38%] rounded-full border-2 border-brand-400 [animation-delay:0.8s]" />
          <div className="radar-ripple absolute inset-[38%] rounded-full border-2 border-brand-400 [animation-delay:1.6s]" />
        </>
      )}
      <div className="absolute inset-[38%] flex items-center justify-center rounded-full bg-brand-600 text-white shadow-md">
        <LocateFixed strokeWidth={2} className="size-5" />
      </div>
    </div>
  );
}
