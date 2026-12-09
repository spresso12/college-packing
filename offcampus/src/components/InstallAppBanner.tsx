"use client";
// "Get the app": one tiny line at the very top, on the first screen each time
// someone opens OffCampus in a phone's web browser. It's gone once they go to
// another page, and closing it hides it for the rest of the visit. OffCampus is a web app, so it can
// be installed on the home screen and then opens full screen like any other app.
//   - Android (Chrome, Samsung Internet, Edge): an "Install" button that opens
//     the phone's own install pop-up.
//   - iPhone / iPad: Apple doesn't let a website install itself (and the
//     share menu a website can open has no "Add to Home Screen"), so it just
//     lists Safari's taps: ⋯ › Share › View More › Add to Home Screen.
//   - Computers: says to open the site on your phone and add it there.
//   - Never shown inside the installed app or the iPhone app.
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Ellipsis, X } from "lucide-react";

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
  const [mode, setMode] = useState<"none" | "android" | "ios" | "computer">("none");
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);

  // First screen only: as soon as you go to another page, it's gone.
  const pathname = usePathname();
  const firstPath = useRef(pathname);
  useEffect(() => {
    if (pathname !== firstPath.current) setMode("none");
  }, [pathname]);

  useEffect(() => {
    // Runs once per opening of the site: the first screen it lands on.
    if (alreadyAnApp() || closedThisVisit()) return;
    if (isIPhoneOrIPad()) {
      setMode("ios");
      return;
    }
    // A computer: point them to their phone (a laptop has no home screen).
    if (!/Android/i.test(navigator.userAgent)) {
      setMode("computer");
      return;
    }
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
      // Private browsing can block storage: it may show again next time.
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

  if (mode === "none") return null;

  // One small line: doesn't push the page down much or cover anything.
  return (
    <div className="flex items-center gap-1.5 py-1 text-xs text-stone-600" role="region" aria-label="Get the OffCampus app">
      {/* Never cut off: on a narrow phone the steps wrap onto a second short line. */}
      <p className="min-w-0 flex-1 leading-tight">
        {mode === "android" ? (
          <>
            Get the app{" "}
            <button type="button" onClick={install} className="font-semibold text-brand-700 underline">
              Install
            </button>
          </>
        ) : mode === "computer" ? (
          <>Get the app: open {window.location.host} on your phone › Add to Home Screen</>
        ) : (
          <>
            Get the app: <Ellipsis aria-label="the three dots" className="inline size-3 align-[-2px]" /> › Share › View
            More › Add to Home Screen
          </>
        )}
      </p>
      <button type="button" onClick={close} className="shrink-0 p-1 text-stone-500" aria-label="Close">
        <X aria-hidden className="size-3.5" />
      </button>
    </div>
  );
}
