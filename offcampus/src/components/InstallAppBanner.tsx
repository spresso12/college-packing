"use client";
// "Get the app": one tiny line at the very top, only on the first screen
// someone sees when they open OffCampus in a phone's web browser. It's gone
// once they go to another page or close it. OffCampus is a web app, so it can
// be installed on the home screen and then opens full screen like any other app.
//   - Android (Chrome, Samsung Internet, Edge): an "Install" button that opens
//     the phone's own install pop-up.
//   - iPhone / iPad: Apple doesn't let a website install itself (and the
//     share menu a website can open has no "Add to Home Screen"), so it just
//     lists Safari's taps: ⋯ › Share › View More › Add to Home Screen.
//   - Never shown inside the installed app or the iPhone app.
// Seen once, it doesn't come back until the next visit (this browser tab only).
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Ellipsis, X } from "lucide-react";

// Chrome's install event (not in TypeScript's built-in types yet).
type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

const SEEN_KEY = "oc-install-banner-seen";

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

function seenThisVisit(): boolean {
  try {
    return sessionStorage.getItem(SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

function markSeen() {
  try {
    sessionStorage.setItem(SEEN_KEY, "1");
  } catch {
    // Private browsing can block storage: it may show again on the next visit's first page.
  }
}

export function InstallAppBanner() {
  // Nothing shows until we know which phone this is (avoids a flash on load).
  const [mode, setMode] = useState<"none" | "android" | "ios">("none");
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);

  // First screen only: as soon as you go to another page, it's gone.
  const pathname = usePathname();
  const firstPath = useRef(pathname);
  useEffect(() => {
    if (pathname !== firstPath.current) setMode("none");
  }, [pathname]);

  useEffect(() => {
    if (alreadyAnApp() || seenThisVisit()) return;
    // This is the first screen of the visit: show it here, and never again this visit.
    markSeen();
    if (isIPhoneOrIPad()) {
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
