// Airport alerts: talks to the native code in the iPhone app
// (AirportMonitor / AirportAlertsPlugin in ios/App/App/AppDelegate.swift).
// On the website (not the app) this feature doesn't exist: available() is false.
import { Capacitor, registerPlugin } from "@capacitor/core";

export type AirportAlertStatus = {
  on: boolean;
  /** iPhone location permission: alerts need "always" to work with the app closed. */
  location: "always" | "whenInUse" | "denied" | "notDetermined";
  airports: number; // how many airports iPhone is watching
};

export type AlertAirport = { id: string; name: string; lat: number; lng: number; radius: number };

type Plugin = {
  enable(options: { airports: AlertAirport[]; home: string; site: string }): Promise<AirportAlertStatus>;
  disable(): Promise<AirportAlertStatus>;
  status(): Promise<AirportAlertStatus>;
};

const AirportAlerts = registerPlugin<Plugin>("AirportAlerts");

/** Only in the iPhone app (a version built with airport alerts). */
export function airportAlertsAvailable(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("AirportAlerts");
}

export const airportAlerts = {
  enable: (airports: AlertAirport[], home: string) => AirportAlerts.enable({ airports, home, site: window.location.origin }),
  disable: () => AirportAlerts.disable(),
  status: () => AirportAlerts.status(),
};
