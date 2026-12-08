"use client";
// Turns push notifications on or off for THIS device (phone or laptop).
// In the iPhone app it uses Apple's notifications (src/lib/app-push.ts);
// in a browser it uses web push.
import { useEffect, useState } from "react";
import { appPush, appPushAvailable } from "@/lib/app-push";
import { removeAppPushToken, removePushSubscription, saveAppPushToken, savePushSubscription } from "./actions";

type Status =
  | "loading"
  | "hidden"
  | "unsupported"
  | "ios-install"
  | "native-app"
  | "app-blocked"
  | "blocked"
  | "off"
  | "on"
  | "working";

// True inside the OffCampus iPhone app (Capacitor adds window.Capacitor).
function inNativeApp(): boolean {
  const cap = (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

// The browser wants the public key as bytes, not as the base64 text in .env.
function keyToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

/**
 * publicKey: the web push key ("" if web push isn't set up).
 * appReady: our server can send iPhone app notifications (APNs keys are set).
 */
export function PushToggle({ publicKey, appReady }: { publicKey: string; appReady: boolean }) {
  const [status, setStatus] = useState<Status>("loading");
  const [isApp, setIsApp] = useState(false); // known only once we're on the phone

  useEffect(() => {
    (async () => {
      if (inNativeApp()) {
        setIsApp(true);
        // An older app version, or the server isn't set up yet: email covers it.
        if (!appReady || !appPushAvailable()) return setStatus("native-app");
        const permission = await appPush.permission();
        if (permission === "denied") return setStatus("app-blocked");
        setStatus(permission === "granted" && appPush.savedToken() ? "on" : "off");
        return;
      }
      if (!publicKey) return setStatus("hidden");
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
        // iPhones only allow push for apps added to the home screen.
        const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent);
        setStatus(isIos ? "ios-install" : "unsupported");
        return;
      }
      if (Notification.permission === "denied") return setStatus("blocked");
      const reg = await navigator.serviceWorker.ready;
      setStatus((await reg.pushManager.getSubscription()) ? "on" : "off");
    })().catch(() => setStatus("unsupported"));
  }, [publicKey, appReady]);

  async function turnOnInApp() {
    setStatus("working");
    try {
      const result = await appPush.register(); // iPhone asks "Allow notifications?" the first time
      setStatus((await saveAppPushToken(result)).ok ? "on" : "off");
    } catch {
      setStatus((await appPush.permission().catch(() => "prompt")) === "denied" ? "app-blocked" : "off");
    }
  }

  async function turnOffInApp() {
    setStatus("working");
    const token = appPush.savedToken();
    appPush.markOff();
    if (token) await removeAppPushToken(token).catch(() => {});
    setStatus("off");
  }

  async function turnOn() {
    if (isApp) return turnOnInApp();
    setStatus("working");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") return setStatus(permission === "denied" ? "blocked" : "off");
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(publicKey) });
      const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
      const result = await savePushSubscription({ endpoint: json.endpoint, keys: json.keys });
      setStatus(result.ok ? "on" : "off");
    } catch {
      setStatus("off");
    }
  }

  async function turnOff() {
    if (isApp) return turnOffInApp();
    setStatus("working");
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      await removePushSubscription(sub.endpoint);
      await sub.unsubscribe();
    }
    setStatus("off");
  }

  const messages: Partial<Record<Status, string>> = {
    unsupported: "This browser doesn't support push notifications.",
    "ios-install": "On iPhone, add OffCampus to your home screen first (Share → Add to Home Screen), then open it from there.",
    "native-app": "Not in the iPhone app yet. You'll get ride updates by email.",
    blocked: "Notifications are blocked for this site. Allow them in your browser settings, then reload.",
    "app-blocked": "Notifications are off for OffCampus. Turn them on in iPhone Settings → OffCampus → Notifications.",
  };

  if (status === "hidden") return null;

  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <p className="font-medium">{isApp ? "Notifications" : "Push on this device"}</p>
        <p className="text-sm text-stone-600">{messages[status] ?? "Alerts even when the app is closed."}</p>
      </div>
      {(status === "on" || status === "off" || status === "working") && (
        <button
          type="button"
          disabled={status === "working"}
          onClick={status === "on" ? turnOff : turnOn}
          className={`${status === "on" ? "btn-secondary" : "btn-primary"} shrink-0 px-3 py-2 text-sm`}
        >
          {status === "working" ? "…" : status === "on" ? "Turn off" : "Turn on"}
        </button>
      )}
    </div>
  );
}
