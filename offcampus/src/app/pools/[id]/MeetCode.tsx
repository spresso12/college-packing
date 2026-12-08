"use client";

// The pool's "meet code" (e.g. "Purple Otter"). At a busy spot, tap
// "Hold up my screen": the phone fills with the pool's color and code, so
// riders can spot each other from across the sidewalk.
import { useState } from "react";

export function MeetCode({ label, hex, names }: { label: string; hex: string; names: string }) {
  const [big, setBig] = useState(false);
  return (
    <>
      <div className="flex items-center justify-between gap-3 rounded-xl p-3 text-white" style={{ backgroundColor: hex }}>
        <div>
          <p className="text-xs opacity-80">Meet code</p>
          <p className="text-xl font-bold">{label}</p>
        </div>
        <button type="button" onClick={() => setBig(true)} className="rounded-full bg-white/20 px-3 py-1.5 text-xs font-semibold">
          Hold up my screen
        </button>
      </div>
      {big && (
        <button
          type="button"
          onClick={() => setBig(false)}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 p-6 text-center text-white"
          style={{ backgroundColor: hex }}
          aria-label="Close meet code"
        >
          <span className="text-lg opacity-90">OffCampus</span>
          <span className="text-6xl font-extrabold leading-tight">{label}</span>
          <span className="text-lg opacity-90">{names}</span>
          <span className="mt-8 text-sm opacity-80">Tap anywhere to close</span>
        </button>
      )}
    </>
  );
}
