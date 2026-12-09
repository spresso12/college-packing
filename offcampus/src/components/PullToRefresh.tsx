"use client";
// Pull down from the top of the page to refresh it, like most phone apps.
// Shows the latest info (were you accepted? a new message?) without leaving
// the page.
//
// Only inside the app (added to the home screen, or the iPhone app). A phone's
// web browser already has its own pull-to-refresh, so we stay out of its way.
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";

const PULL_TO_REFRESH = 70; // pixels to pull before letting go refreshes
const MAX_PULL = 110; // the arrow stops following your finger here

function insideTheApp(): boolean {
  const cap = (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  if (cap?.isNativePlatform?.()) return true; // the iPhone app
  if (window.matchMedia("(display-mode: standalone)").matches) return true; // installed (Android)
  return (navigator as { standalone?: boolean }).standalone === true; // added to an iPhone home screen
}

export function PullToRefresh() {
  const router = useRouter();
  const [pull, setPull] = useState(0); // how far down you've pulled
  const [refreshing, setRefreshing] = useState(false);
  const start = useRef<{ x: number; y: number } | null>(null);
  const pullRef = useRef(0);

  useEffect(() => {
    if (!insideTheApp()) return;

    function onStart(e: TouchEvent) {
      // Only when the page is scrolled all the way up.
      if (window.scrollY > 0 || e.touches.length !== 1) return;
      // Not inside a box that scrolls on its own and isn't at its top (like a
      // group chat: dragging down there scrolls back to older messages).
      for (let el = e.target as HTMLElement | null; el && el !== document.body; el = el.parentElement) {
        if (el.scrollTop > 0) return;
      }
      start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }
    function onMove(e: TouchEvent) {
      if (!start.current) return;
      const dx = e.touches[0].clientX - start.current.x;
      const dy = e.touches[0].clientY - start.current.y;
      // Sideways swipes (like deleting a chat) or scrolling up aren't a pull.
      if (dy <= 0 || Math.abs(dx) > dy || window.scrollY > 0) {
        start.current = null;
        pullRef.current = 0;
        setPull(0);
        return;
      }
      pullRef.current = Math.min(MAX_PULL, dy * 0.6); // a little resistance, like iOS
      setPull(pullRef.current);
    }
    function onEnd() {
      if (!start.current) return;
      start.current = null;
      const far = pullRef.current >= PULL_TO_REFRESH;
      pullRef.current = 0;
      setPull(0);
      if (!far) return;
      setRefreshing(true);
      // Re-loads this page's info from the server, keeping your place.
      router.refresh();
      // router.refresh() doesn't say when it's done, so show the spinner briefly.
      setTimeout(() => setRefreshing(false), 900);
    }

    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd);
    window.addEventListener("touchcancel", onEnd);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
    };
  }, [router]);

  if (pull === 0 && !refreshing) return null;
  const ready = pull >= PULL_TO_REFRESH;
  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-0 z-30 flex justify-center pt-[env(safe-area-inset-top)]"
      style={{ transform: `translateY(${refreshing ? 56 : pull * 0.8}px)` }}
      role="status"
      aria-label={refreshing ? "Refreshing" : ready ? "Let go to refresh" : "Pull to refresh"}
    >
      <span className="flex size-9 items-center justify-center rounded-full bg-white shadow-md ring-1 ring-stone-200">
        <RefreshCw
          aria-hidden
          className={`size-4 text-brand-700 ${refreshing ? "animate-spin" : ""}`}
          // Turns as you pull, so you can see when it's far enough.
          style={refreshing ? undefined : { transform: `rotate(${(pull / PULL_TO_REFRESH) * 270}deg)`, opacity: ready ? 1 : 0.6 }}
        />
      </span>
    </div>
  );
}
