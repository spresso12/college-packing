"use client";
// Phone-style tab bar fixed to the bottom of the screen.

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/board", label: "Rides", icon: "🚗" },
  { href: "/trips/new", label: "Post", icon: "➕" },
  { href: "/trips", label: "My trips", icon: "🧳" },
  { href: "/profile", label: "Profile", icon: "👤" },
];

export function BottomNav() {
  const pathname = usePathname();

  // The tab whose link is the longest match for the current URL is "active".
  // (So /trips/new highlights "Post", not "My trips".)
  const active = TABS.filter((t) => pathname === t.href || pathname.startsWith(`${t.href}/`)).sort(
    (a, b) => b.href.length - a.href.length,
  )[0]?.href;

  return (
    <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-stone-200 bg-white/95 backdrop-blur pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto grid max-w-md grid-cols-4">
        {TABS.map((tab) => (
          <li key={tab.href}>
            <Link
              href={tab.href}
              aria-current={active === tab.href ? "page" : undefined}
              className={`relative flex flex-col items-center gap-0.5 py-2 text-xs ${
                active === tab.href ? "font-semibold text-brand-700" : "text-stone-500"
              }`}
            >
              {/* A short bar in the school color marks the current tab. */}
              {active === tab.href && <span className="absolute inset-x-6 top-0 h-0.5 rounded-full bg-brand-600" />}
              <span className="text-lg leading-none">{tab.icon}</span>
              {tab.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
