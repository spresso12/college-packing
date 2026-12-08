"use client";

// "Airport alerts" switch on Near me. Only shows inside the iPhone app.
// When on, iPhone tells you when you arrive at an airport (even with the app
// closed): "You're at San Francisco International Airport. Look for Stanford
// students heading back now?" Tapping it opens Near me.
import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { airportAlerts, airportAlertsAvailable, type AirportAlertStatus, type AlertAirport } from "@/lib/airport-alerts";

export function AirportAlertsToggle({ airports, home }: { airports: AlertAirport[]; home: string }) {
  const [status, setStatus] = useState<AirportAlertStatus | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!airportAlertsAvailable()) return;
    airportAlerts
      .status()
      .then(async (s) => {
        // Already on: refresh the airport list (in case airports changed).
        setStatus(s.on ? await airportAlerts.enable(airports, home) : s);
      })
      .catch(() => {});
  }, [airports, home]);

  if (!status) return null; // website, or an older app version

  async function toggle() {
    setBusy(true);
    try {
      const next = status!.on ? await airportAlerts.disable() : await airportAlerts.enable(airports, home);
      setStatus(next);
      // iPhone asks for permission in a popup: check again once they've answered.
      if (next.on) setTimeout(() => airportAlerts.status().then(setStatus).catch(() => {}), 4000);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card space-y-3">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700">
          <BellRing aria-hidden strokeWidth={1.75} className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="section-title">Airport alerts</h2>
          <p className="text-stone-600">
            Get a notification when you land, even with the app closed, to find {home} students at the airport heading back.
          </p>
        </div>
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={status.on}
        onClick={toggle}
        disabled={busy}
        className={status.on ? "btn-secondary w-full" : "btn-primary w-full"}
      >
        {status.on ? "Turn off airport alerts" : "Turn on airport alerts"}
      </button>

      {status.on && status.location === "always" && (
        <p className="text-emerald-800"><strong>On.</strong> We&apos;ll let you know when you arrive at an airport.</p>
      )}
      {status.on && (status.location === "whenInUse" || status.location === "notDetermined") && (
        <p className="rounded-xl bg-amber-50 p-3 text-amber-900">
          <strong>One more step:</strong> for alerts while the app is closed, set location to <strong>Always</strong>: Settings → OffCampus → Location → Always.
        </p>
      )}
      {status.on && status.location === "denied" && (
        <p className="rounded-xl bg-amber-50 p-3 text-amber-900">
          Location is off for OffCampus. Turn it on in Settings → OffCampus → Location → Always.
        </p>
      )}
      <p className="text-sm text-stone-600">
        Your iPhone checks this itself. Nothing is sent to OffCampus until you choose to start looking, and we never track where you go.
      </p>
    </section>
  );
}
