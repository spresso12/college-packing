"use client";
// Phone-style tab bar fixed to the bottom of the screen.
//
// Each tab remembers where you were, like the tabs in a phone app: open a
// chat in Messages, switch to My trips, then tap Messages again and you're
// back in that chat, scrolled to the same place. Tapping the tab you're
// already on takes you to its start. (The ride form also keeps what you've
// typed: see NewTripForm.)

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Car, Luggage, MessageCircle, Radar } from "lucide-react";
import { NEAR_ME_ENABLED } from "@/lib/features";

const ALL_TABS = [
  // Rides: enter where you're going (join a ride or post yours), and see all upcoming rides.
  { href: "/board", label: "Rides", icon: Car },
  { href: "/nearby", label: "Near me", icon: Radar },
  { href: "/trips", label: "My trips", icon: Luggage },
  // Your profile is the photo in the top bar.
  { href: "/messages", label: "Messages", icon: MessageCircle },
];
// "Near me" is switched off for now (see lib/features.ts).
const TABS = ALL_TABS.filter((t) => NEAR_ME_ENABLED || t.href !== "/nearby");

// Where each tab was left: { "/messages": { path: "/messages/abc", y: 420, at: 1765... } }.
// Kept in this browser tab only, and forgotten after an hour.
const PLACES_KEY = "oc-tab-places";
const REMEMBER_MS = 60 * 60_000;
type Places = Record<string, { path: string; y: number; at: number }>;

function readPlaces(): Places {
  try {
    const all = JSON.parse(
      sessionStorage.getItem(PLACES_KEY) ?? "{}",
    ) as Places;
    return Object.fromEntries(
      Object.entries(all).filter(([, p]) => Date.now() - p.at < REMEMBER_MS),
    );
  } catch {
    return {};
  }
}

function writePlaces(places: Places) {
  try {
    sessionStorage.setItem(PLACES_KEY, JSON.stringify(places));
  } catch {
    // Storage blocked: tabs just open at their start.
  }
}

/** `unread`: unread ride-chat messages (a red number on Messages). */
export function BottomNav({ unread = 0 }: { unread?: number }) {
  const pathname = usePathname();

  // The tab whose link is the longest match for the current URL is "active".
  // (So /trips/abc highlights "My trips".)
  const active = TABS.filter(
    (t) => pathname === t.href || pathname.startsWith(`${t.href}/`),
  ).sort((a, b) => b.href.length - a.href.length)[0]?.href;

  // Read on the device only (the server can't see sessionStorage).
  const [places, setPlaces] = useState<Places>({});
  useEffect(() => {
    const now = readPlaces();
    // Remember the page this tab is on now (just the path: no one-time ?flags).
    if (active)
      now[active] = {
        path: pathname,
        y: now[active]?.path === pathname ? now[active].y : 0,
        at: Date.now(),
      };
    writePlaces(now);
    setPlaces(now);
  }, [active, pathname]);

  // After a tab tap, go back to where that page was scrolled.
  const scrollTo = useRef<{ path: string; y: number } | null>(null);
  useEffect(() => {
    const want = scrollTo.current;
    if (!want || want.path !== pathname) return;
    scrollTo.current = null;
    // Wait a frame so the page has drawn before scrolling.
    requestAnimationFrame(() => window.scrollTo(0, want.y));
  }, [pathname]);

  // Leaving this tab for another: note how far down this page you were.
  function leave(to: string) {
    const now = readPlaces();
    if (active)
      now[active] = { path: pathname, y: window.scrollY, at: Date.now() };
    writePlaces(now);
    const place = now[to];
    scrollTo.current = place ? { path: place.path, y: place.y } : null;
  }

  return (
    <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-stone-200 bg-white/95 backdrop-blur pb-[env(safe-area-inset-bottom)]">
      <ul
        className={`mx-auto grid max-w-md ${TABS.length === 4 ? "grid-cols-4" : "grid-cols-3"}`}
      >
        {TABS.map((tab) => {
          // Another tab: back to where you left it. This tab: to its start.
          const saved = active !== tab.href ? places[tab.href] : undefined;
          return (
            <li key={tab.href}>
              <Link
                href={saved?.path ?? tab.href}
                // We scroll it ourselves (to where you were), so don't jump to the top.
                scroll={!saved}
                onClick={() =>
                  active !== tab.href ? leave(tab.href) : undefined
                }
                aria-current={active === tab.href ? "page" : undefined}
                className={`relative flex flex-col items-center gap-0.5 py-2 text-sm ${
                  active === tab.href
                    ? "font-semibold text-brand-700"
                    : "text-stone-600"
                }`}
              >
                {/* A short bar in the school color marks the current tab. */}
                {active === tab.href && (
                  <span className="absolute inset-x-6 top-0 h-0.5 rounded-full bg-brand-600" />
                )}
                <span className="relative">
                  <tab.icon
                    aria-hidden
                    strokeWidth={active === tab.href ? 2.25 : 1.75}
                    className="size-5"
                  />
                  {tab.href === "/messages" && unread > 0 && (
                    <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-bold leading-none text-white">
                      {unread > 9 ? "9+" : unread}
                      <span className="sr-only"> unread messages</span>
                    </span>
                  )}
                </span>
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
