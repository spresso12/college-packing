"use client";
// Phone-style tab bar fixed to the bottom of the screen.

import Link from "next/link";
import { usePathname } from "next/navigation";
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

/** `unread`: unread ride-chat messages (a red number on Messages). */
export function BottomNav({ unread = 0 }: { unread?: number }) {
  const pathname = usePathname();

  // The tab whose link is the longest match for the current URL is "active".
  // (So /trips/abc highlights "My trips".)
  const active = TABS.filter((t) => pathname === t.href || pathname.startsWith(`${t.href}/`)).sort(
    (a, b) => b.href.length - a.href.length,
  )[0]?.href;

  return (
    <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-stone-200 bg-white/95 backdrop-blur pb-[env(safe-area-inset-bottom)]">
      <ul className={`mx-auto grid max-w-md ${TABS.length === 4 ? "grid-cols-4" : "grid-cols-3"}`}>
        {TABS.map((tab) => (
          <li key={tab.href}>
            <Link
              href={tab.href}
              aria-current={active === tab.href ? "page" : undefined}
              className={`relative flex flex-col items-center gap-0.5 py-2 text-sm ${
                active === tab.href ? "font-semibold text-brand-700" : "text-stone-600"
              }`}
            >
              {/* A short bar in the school color marks the current tab. */}
              {active === tab.href && <span className="absolute inset-x-6 top-0 h-0.5 rounded-full bg-brand-600" />}
              <span className="relative">
                <tab.icon aria-hidden strokeWidth={active === tab.href ? 2.25 : 1.75} className="size-5" />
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
        ))}
      </ul>
    </nav>
  );
}
