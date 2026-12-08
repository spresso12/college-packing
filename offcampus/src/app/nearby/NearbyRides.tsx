"use client";

// The "Near me" tab (live). Out somewhere and heading back to campus? Pick how
// long you'll wait, tap "Start looking", and see other students close by who
// are looking right now too. The radar keeps sweeping while you look, and the
// list refreshes on its own. Rules and privacy: lib/nearby.ts.
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { BellRing, CircleCheck, LocateFixed, UserPlus } from "lucide-react";
import { checkLooking, setRadius, startLooking, stopLooking, type LiveState } from "./actions";
import { requestToJoin } from "@/app/pools/actions";
import { getLocation, LocateError, locationAllowed } from "@/lib/locate";
import { Avatar } from "@/components/Avatar";
import { ReliabilityScore } from "@/components/ReliabilityScore";
import { PeopleWithScores } from "@/components/RideBits";
import { Ico } from "@/components/icons";
import { countdown, milesText, RADIUS_MILES, WAIT_MINUTES, waitText } from "@/lib/nearby";

type Looking = Extract<LiveState, { looking: true }>;

// How often the list refreshes while you look.
const REFRESH_MS = 15_000;
// Starting takes at least this long, so the radar reads as "searching".
const MIN_START_MS = 1800;

const LOCATE_ERRORS = {
  denied: "Location is off for OffCampus. Turn it on in Settings (on iPhone: Settings → OffCampus → Location), then try again.",
  off: "Location Services are off on this device. Turn them on in Settings, then try again.",
  failed: "We couldn't find your location. Step outside or near a window and try again.",
  rough:
    "Your phone is only sharing a rough location, so we can't tell who's really near you. On iPhone: Settings → OffCampus → Location → turn on Precise Location. Then try again.",
};

export function NearbyRides({ home }: { home: string }) {
  const [wait, setWait] = useState<number>(WAIT_MINUTES.default);
  const [party, setParty] = useState(1);
  const [radius, setRadiusChoice] = useState<number>(RADIUS_MILES.default);
  const [live, setLive] = useState<Looking | null>(null);
  const [starting, setStarting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [, tick] = useState(0); // re-render every second for the countdown
  const wasLooking = useRef(false);

  const apply = useCallback((s: LiveState) => {
    if (!s.ok) {
      setMessage(s.error);
      return;
    }
    if (s.looking) {
      if (!wasLooking.current) setRadiusChoice(s.radiusMiles); // show your saved distance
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
    const clock = setInterval(() => tick((n) => n + 1), 1_000);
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
      const result = await startLooking(me.lat, me.lng, minutes, party, radius);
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

  async function changeRadius(miles: number) {
    setRadiusChoice(miles);
    apply(await setRadius(miles));
  }

  const searching = starting || Boolean(live && !live.rideHref);
  const left = live ? countdown(live.expiresAt - Date.now()) : "";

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
                Near {live.place} · within {milesText(live.radiusMiles)}
              </p>
              <p className="mt-2 text-3xl font-bold tabular-nums text-stone-900" aria-label={`${left} left`}>
                {left}
              </p>
              <p className="text-sm text-stone-600">left to wait</p>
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
          <Slider label="How long will you wait?" range={WAIT_MINUTES} show={waitText} value={wait} onChange={setWait} />
          <Slider label="How far will you go?" range={RADIUS_MILES} show={milesText} value={radius} onChange={setRadiusChoice} />
          <Choice label="How many of you?" options={[1, 2, 3, 4].map((n) => ({ value: n, text: String(n) }))} value={party} onChange={setParty} />
          <button type="button" onClick={() => start()} disabled={starting} className="btn-primary w-full gap-2 text-base">
            <LocateFixed aria-hidden strokeWidth={1.75} className="size-5" />
            {starting ? "Starting…" : "Start looking"}
          </button>
          <p className="text-center text-sm text-stone-600">
            Others see your first name and about how far away you are.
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
              {live.scheduled.length > 0
                ? "No one else is looking live right now, but there are rides already planned below."
                : "No one else nearby is looking yet."}
            </p>
          ) : (
            <ul className="divide-y divide-stone-100 rounded-xl border border-stone-200">
              {live.people.map((p) => (
                <li key={p.tripId} className="flex items-center gap-3 px-3 py-3">
                  <Avatar src={p.image} name={p.name} size={40} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-stone-900">
                      {p.name}
                      <ReliabilityScore score={p.score} />
                      {p.year && <span className="font-normal text-stone-600"> · {p.year}</span>}
                    </p>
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

          {/* You don't have to stare at this page: your spot stays on until the timer ends. */}
          <p className="flex items-start gap-2 rounded-xl bg-brand-50 px-3 py-2.5 text-sm text-brand-900">
            <Ico as={BellRing} className="mt-0.5 shrink-0" />
            <span>
              <strong>You can close the app.</strong> We&apos;ll notify you when someone nearby starts looking or
              wants to ride with you.
            </span>
          </p>

          {live.scheduled.length > 0 && (
            <div className="space-y-2 pt-2">
              <h3 className="section-title">Rides already planned</h3>
              <p className="text-stone-600">Leaving while you wait, from within {milesText(live.radiusMiles)}.</p>
              <ul className="divide-y divide-stone-100 rounded-xl border border-stone-200">
                {live.scheduled.map((r) => (
                  <li key={r.key} className="space-y-2 px-3 py-3">
                    <Link href={r.href} className="block">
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
                      <span className="block text-stone-600">
                        <PeopleWithScores people={r.riders} /> · starts {r.distance}
                      </span>
                    </Link>
                    {r.asked ? (
                      <p className="text-sm font-semibold text-stone-700">Asked to join</p>
                    ) : (
                      <form action={requestToJoin}>
                        <input type="hidden" name="myTripId" value={live.myTripId} />
                        {"poolId" in r.join ? (
                          <input type="hidden" name="poolId" value={r.join.poolId} />
                        ) : (
                          <input type="hidden" name="targetTripId" value={r.join.targetTripId} />
                        )}
                        <button type="submit" className="btn-primary w-full py-2">Ask to join</button>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <Slider
            label="How far you'll go"
            range={RADIUS_MILES}
            show={milesText}
            value={radius}
            onChange={setRadiusChoice}
            onDone={changeRadius}
          />
          <Slider
            label="How long you'll wait, from now"
            range={WAIT_MINUTES}
            show={waitText}
            value={wait}
            onChange={setWait}
            onDone={(m) => start(m)}
          />
          <button type="button" onClick={stop} className="btn-secondary w-full">Stop looking</button>
        </div>
      )}
    </section>
  );
}

/**
 * A line you drag. The big value above it updates while you drag; `onDone`
 * runs once you stop (used while looking, to save the change).
 */
function Slider({
  label,
  range,
  show,
  value,
  onChange,
  onDone,
}: {
  label: string;
  range: { min: number; max: number; step: number };
  show: (v: number) => string;
  value: number;
  onChange: (v: number) => void;
  onDone?: (v: number) => void;
}) {
  // Save shortly after you stop dragging (works the same for touch, mouse and keys).
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function changed(v: number) {
    onChange(v);
    if (!onDone) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => onDone(v), 700);
  }
  return (
    <label className="block">
      <span className="flex items-baseline justify-between gap-3">
        <span className="label mb-0">{label}</span>
        {/* "Up to": you wait at most this long, and go at most this far. */}
        <span className="text-lg font-bold whitespace-nowrap text-stone-900">Up to {show(value)}</span>
      </span>
      <input
        type="range"
        min={range.min}
        max={range.max}
        step={range.step}
        value={value}
        onChange={(e) => changed(Number(e.target.value))}
        className="slider mt-2 w-full"
        style={{ "--pct": `${((value - range.min) / (range.max - range.min)) * 100}%` } as React.CSSProperties}
      />
      <span className="flex justify-between text-sm text-stone-600">
        <span>{show(range.min)}</span>
        <span>{show(range.max)}</span>
      </span>
    </label>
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
