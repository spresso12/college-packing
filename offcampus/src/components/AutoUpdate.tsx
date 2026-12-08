"use client";
// Keeps phones on the newest version of the site.
//
// A page that stays open (or a home-screen app) doesn't refresh by itself
// after we deploy. So when you come back to it, we ask /api/version which
// version is live. If it changed since this page loaded, the page reloads.
// We only check when you return to the app, never while you're typing.
import { useEffect } from "react";

async function liveVersion(): Promise<string | null> {
  try {
    const res = await fetch("/api/version", { cache: "no-store" });
    return res.ok ? ((await res.json()) as { version: string }).version : null;
  } catch {
    return null; // offline: try again next time
  }
}

export function AutoUpdate() {
  useEffect(() => {
    let loadedVersion: string | null = null;
    liveVersion().then((v) => (loadedVersion = v));

    const check = async () => {
      if (document.visibilityState !== "visible" || !loadedVersion) return;
      const now = await liveVersion();
      if (now && now !== loadedVersion) window.location.reload();
    };
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, []);
  return null;
}
