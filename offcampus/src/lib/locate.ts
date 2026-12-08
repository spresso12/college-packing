// Get the phone's location once, for "Near me".
//
// In the iPhone app we use Capacitor's native location plugin: iPhone shows its
// own "Allow OffCampus to use your location?" prompt (the text comes from
// NSLocationWhenInUseUsageDescription in ios/App/App/Info.plist), just once.
// On the website we use the browser's location, which asks in the browser.
import { Capacitor } from "@capacitor/core";
import { Geolocation } from "@capacitor/geolocation";

export type Spot = { lat: number; lng: number };

/**
 * A reading worse than this (in meters) is too rough to match people: on
 * iPhone it usually means "Precise Location" is off, which blurs you to a
 * few miles. We'd rather ask than pair you with someone who isn't nearby.
 */
export const ROUGHEST_METERS = 1000;

// Ask for the GPS-quality reading (not the quick Wi-Fi/cell guess), and
// don't reuse one older than 30 seconds, since people walk around airports.
const OPTIONS = { enableHighAccuracy: true, timeout: 20_000, maximumAge: 30_000 };

/** Why we couldn't get a location: "denied" = the student said no / turned it off;
 *  "rough" = we got one, but it's too blurry to tell who's near you. */
export class LocateError extends Error {
  constructor(public reason: "denied" | "off" | "failed" | "rough") {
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
    let pos;
    try {
      pos = await Geolocation.getCurrentPosition(OPTIONS);
    } catch {
      throw new LocateError("failed");
    }
    return checked(pos.coords);
  }

  if (!("geolocation" in navigator)) throw new LocateError("off");
  return new Promise((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        try {
          resolve(checked(pos.coords));
        } catch (e) {
          reject(e);
        }
      },
      (err) => reject(new LocateError(err.code === err.PERMISSION_DENIED ? "denied" : "failed")),
      OPTIONS,
    ),
  );
}

/** The phone tells us how sure it is (accuracy, in meters). Too unsure: say so. */
function checked(coords: { latitude: number; longitude: number; accuracy: number }): Spot {
  if (!(coords.accuracy <= ROUGHEST_METERS)) throw new LocateError("rough");
  return { lat: coords.latitude, lng: coords.longitude };
}
