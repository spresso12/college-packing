"use client";

import { useEffect } from "react";

/**
 * Registers /sw.js so the app can be installed on a phone's home screen
 * (a "PWA"). In Milestone 6 the service worker also handles push notifications.
 */
export function RegisterServiceWorker() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Not fatal: the site works fine without it.
      });
    }
  }, []);
  return null;
}
