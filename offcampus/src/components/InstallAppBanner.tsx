"use client";
// "Get the app" banner, shown each time someone opens OffCampus in a phone's
// web browser. OffCampus is a web app, so it can be installed on the home
// screen and then opens full screen like any other app.
//   - Android (Chrome, Samsung Internet, Edge): an "Install" button that opens
//     the phone's own install pop-up.
//   - iPhone / iPad: Apple doesn't let a website install itself, so our
//     button opens Safari's share menu for you (no hunting for the Share
//     button), with 3 short steps: scroll to "Add to Home Screen", tap Add.
//   - Never shown inside the installed app or the iPhone app.
// Closing it hides it until the next visit (this browser tab only).
import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";
import { Ico } from "@/components/icons";

// Chrome's install event (not in TypeScript's built-in types yet).
type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

const CLOSED_KEY = "oc-install-banner-closed";

function alreadyAnApp(): boolean {
  const cap = (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  if (cap?.isNativePlatform?.()) return true; // the iPhone app
  if (window.matchMedia("(display-mode: standalone)").matches) return true; // installed on Android
  return (navigator as { standalone?: boolean }).standalone === true; // added to an iPhone home screen
}

function isIPhoneOrIPad(): boolean {
  const ua = navigator.userAgent;
  // iPads on iPadOS 13+ say "Macintosh" but have a touch screen.
  return /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
}

function closedThisVisit(): boolean {
  try {
    return sessionStorage.getItem(CLOSED_KEY) === "1";
  } catch {
    return false;
  }
}

export function InstallAppBanner() {
  // Nothing shows until we know which phone this is (avoids a flash on load).
  const [mode, setMode] = useState<"none" | "android" | "ios">("none");
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);
  // Can this browser open the share menu for us? (Safari on iPhone can.)
  const [canOpenShare, setCanOpenShare] = useState(false);

  useEffect(() => {
    if (alreadyAnApp() || closedThisVisit()) return;
    if (isIPhoneOrIPad()) {
      setCanOpenShare(typeof navigator.share === "function");
      setMode("ios");
      return;
    }
    // Phones and tablets only (a laptop's Chrome can install too, but
    // "home screen" makes no sense there).
    if (!/Android/i.test(navigator.userAgent)) return;
    // Android: the browser says "this can be installed" with this event.
    const onPrompt = (e: Event) => {
      e.preventDefault(); // show our banner instead of the browser's small bar
      setInstallEvent(e as InstallPromptEvent);
      setMode("android");
    };
    const onInstalled = () => setMode("none");
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  function close() {
    setMode("none");
    try {
      sessionStorage.setItem(CLOSED_KEY, "1");
    } catch {
      // Private browsing can block storage: it just shows again next page.
    }
  }

  async function install() {
    if (!installEvent) return;
    await installEvent.prompt();
    const { outcome } = await installEvent.userChoice;
    setInstallEvent(null);
    if (outcome === "accepted") setMode("none");
    else close();
  }

  // iPhone: open the share menu, where "Add to Home Screen" is.
  async function openShareMenu() {
    try {
      await navigator.share({ title: "OffCampus", url: window.location.href });
    } catch {
      // Closed the menu without picking anything: nothing to do.
    }
  }

  if (mode === "none") return null;

  return (
    <div className="card mt-4 flex items-start gap-3 text-sm" role="region" aria-label="Get the OffCampus app">
      <img src="/icon-192.png" alt="" width={44} height={44} className="shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-stone-900">Get the OffCampus app</p>
        {mode === "android" ? (
          <>
            <p className="text-stone-600">Put it on your home screen. It opens like a normal app, one tap away.</p>
            <button type="button" onClick={install} className="btn-primary mt-2 py-2">
              <Ico as={Download} className="mr-1" />Install
            </button>
          </>
        ) : (
          <>
            <p className="text-stone-600">Put it on your home screen. It opens like a normal app.</p>
            {canOpenShare && (
              <button type="button" onClick={openShareMenu} className="btn-primary mt-2 py-2">
                <Ico as={Share} className="mr-1" />Add to Home Screen
              </button>
            )}
            <ol className="mt-2 list-decimal space-y-0.5 pl-5 text-stone-700">
              {canOpenShare ? (
                <li>Tap the button above.</li>
              ) : (
                <li>
                  Tap <Ico as={Share} className="mx-0.5" /> <strong>Share</strong> at the bottom of Safari (on newer iPhones, tap{" "}
                  <strong>⋯</strong> first).
                </li>
              )}
              <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
              <li>Tap <strong>Add</strong>.</li>
            </ol>
          </>
        )}
      </div>
      <button type="button" onClick={close} className="shrink-0 p-1 text-stone-500" aria-label="Close">
        <Ico as={X} className="size-5" />
      </button>
    </div>
  );
}
