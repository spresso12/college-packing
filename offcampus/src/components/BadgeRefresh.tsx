"use client";
// The unread badges (the bell and the Messages tab) are drawn by the layout,
// which Next.js doesn't reload when you tap from page to page. So after you
// leave a chat or the notifications page (which mark things read), and when
// you come back to the app after a while, this asks for fresh counts.
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

const AWAY_MS = 60_000; // back after a minute or more: refresh

export function BadgeRefresh() {
  const router = useRouter();
  const pathname = usePathname();
  const previous = useRef(pathname);

  // Just left a chat or the notifications page.
  useEffect(() => {
    const was = previous.current;
    previous.current = pathname;
    if (was !== pathname && (was.startsWith("/messages/") || was === "/notifications")) router.refresh();
  }, [pathname, router]);

  // Came back to the app (or tab) after a while.
  useEffect(() => {
    let hiddenAt = 0;
    function onVisibility() {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > AWAY_MS) router.refresh();
    }
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [router]);

  return null;
}
