// Get the phone's location once, for "Near me".
//
// In the iPhone app we use Capacitor's native location plugin: iPhone shows its
// own "Allow OffCampus to use your location?" prompt (the text comes from
// NSLocationWhenInUseUsageDescription in ios/App/App/Info.plist), just once.
// On the website we use the browser's location, which asks in the browser.
import { Capacitor } from "@capacitor/core";
import { Geolocation } from "@capacitor/geolocation";

export type Spot = { lat: number; lng: number };

/** Why we couldn't get a location: "denied" = the student said no / turned it off. */
export class LocateError extends Error {
  constructor(public reason: "denied" | "off" | "failed") {
    super(reason);
  }
}

const isApp = () => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("Geolocation");

/** Has the student already allowed location? (Then we can search without a tap.) */
export async function locationAllowed(): Promise<boolean> {
  try {
    if (isApp()) return (await Geolocation.checkPermissions()).location === "granted";
    const p = await navigator.permissions?.query({ name: "geolocation" });
    return p?.state === "granted";
  } catch {
    return false; // older browsers can't tell us; we just wait for a tap
  }
}

export async function getLocation(): Promise<Spot> {
  if (isApp()) {
    let status;
    try {
      status = (await Geolocation.checkPermissions()).location;
    } catch {
      throw new LocateError("off"); // Location Services are off for the whole phone
    }
    if (status === "denied") throw new LocateError("denied");
    if (status !== "granted") {
      const asked = await Geolocation.requestPermissions({ permissions: ["location"] });
      if (asked.location !== "granted") throw new LocateError("denied");
    }
    try {
      const pos = await Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 15_000, maximumAge: 60_000 });
      return { lat: pos.coords.latitude, lng: pos.coords.longitude };
    } catch {
      throw new LocateError("failed");
    }
  }

  if (!("geolocation" in navigator)) throw new LocateError("off");
  return new Promise((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      (err) => reject(new LocateError(err.code === err.PERMISSION_DENIED ? "denied" : "failed")),
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 60_000 },
    ),
  );
}
