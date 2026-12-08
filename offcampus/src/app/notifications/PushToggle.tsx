"use client";
// Turns push notifications on or off for THIS device (phone or laptop).
import { useEffect, useState } from "react";
import { removePushSubscription, savePushSubscription } from "./actions";

type Status = "loading" | "unsupported" | "ios-install" | "native-app" | "blocked" | "off" | "on" | "working";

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

export function PushToggle({ publicKey }: { publicKey: string }) {
  const [status, setStatus] = useState<Status>("loading");

  useEffect(() => {
    (async () => {
      // Web push doesn't work inside the iPhone app; email covers it for now.
      if (inNativeApp()) return setStatus("native-app");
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
  }, []);

  async function turnOn() {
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
  };

  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <p className="font-medium">Push on this device</p>
        <p className="text-xs text-stone-500">{messages[status] ?? "Alerts even when the app is closed."}</p>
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
