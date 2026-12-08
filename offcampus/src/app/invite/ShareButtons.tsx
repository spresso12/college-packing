"use client";
// "Share" (the phone's share sheet) and "Copy link" buttons.
import { useState } from "react";

export function ShareButtons({ url, text }: { url: string; text: string }) {
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator !== "undefined" && "share" in navigator;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked: the link is visible to copy by hand.
    }
  }

  return (
    <div className="grid grid-cols-2 gap-2">
      {canShare ? (
        <button type="button" onClick={() => navigator.share({ title: "OffCampus", text, url }).catch(() => {})} className="btn-primary py-2">
          Share
        </button>
      ) : (
        <a href={`sms:?&body=${encodeURIComponent(`${text} ${url}`)}`} className="btn-primary py-2">Text it</a>
      )}
      <button type="button" onClick={copy} className="btn-secondary py-2">{copied ? "✓ Copied" : "Copy link"}</button>
    </div>
  );
}
