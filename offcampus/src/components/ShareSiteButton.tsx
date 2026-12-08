"use client";

// "Share" in the top bar: sends the OffCampus website to a friend.
// On phones it opens the share sheet (Messages, Instagram, ...). On computers
// (no share sheet) it copies the link and says "Link copied".
import { useState } from "react";
import { Check, Share } from "lucide-react";

const TEXT = "Splitting rides to the airport and around town with other students on OffCampus:";

export function ShareSiteButton({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);

  async function share() {
    if (navigator.share) {
      // Closing the share sheet without sharing counts as an error: ignore it.
      await navigator.share({ title: "OffCampus", text: TEXT, url }).catch(() => {});
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked (rare): show the link so it can be copied by hand.
      window.prompt("Copy this link:", url);
    }
  }

  return (
    <button
      type="button"
      onClick={share}
      aria-label={copied ? "Link copied" : "Share OffCampus"}
      // Icon only on phones (the top bar is tight); the word "Share" on wider screens.
      className="flex h-8 shrink-0 items-center gap-1 rounded-full bg-white/15 px-2 text-xs font-semibold hover:bg-white/25 sm:px-2.5"
    >
      {copied ? (
        <>
          <Check aria-hidden strokeWidth={2} className="size-4" />
          <span className="hidden sm:inline">Copied</span>
        </>
      ) : (
        <>
          <Share aria-hidden strokeWidth={1.75} className="size-4" />
          <span className="hidden sm:inline">Share</span>
        </>
      )}
    </button>
  );
}
