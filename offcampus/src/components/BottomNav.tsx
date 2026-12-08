"use client";
// Phone-style tab bar fixed to the bottom of the screen.

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/board", label: "Board", icon: "🗺️" },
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
    <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white/95 backdrop-blur pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto grid max-w-md grid-cols-4">
        {TABS.map((tab) => (
          <li key={tab.href}>
            <Link
              href={tab.href}
              aria-current={active === tab.href ? "page" : undefined}
              className={`flex flex-col items-center py-2 text-xs ${
                active === tab.href ? "font-semibold text-indigo-600" : "text-slate-500"
              }`}
            >
              <span className="text-lg leading-none">{tab.icon}</span>
              {tab.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
