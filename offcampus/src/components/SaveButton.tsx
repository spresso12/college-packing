"use client";

// A form's Save button that shows "Saving…" and then "Saved" right on the button.
// Saving refreshes the page in place (no redirect), so you stay where you were.
// Put it inside a <form action={serverAction}>.
import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { Check } from "lucide-react";

// pendingLabel / doneLabel: other words, e.g. "Sending…" and "Sent" for a Send button.
type Props = { children?: React.ReactNode; className?: string; pendingLabel?: string; doneLabel?: string };

export function SaveButton({
  children = "Save",
  className = "btn-secondary px-3 py-2",
  pendingLabel = "Saving…",
  doneLabel = "Saved",
}: Props) {
  const { pending } = useFormStatus();
  const [saved, setSaved] = useState(false);
  const wasPending = useRef(false);

  useEffect(() => {
    // Saving just finished: show "Saved" for a few seconds.
    if (wasPending.current && !pending) {
      setSaved(true);
      const timer = setTimeout(() => setSaved(false), 2500);
      wasPending.current = false;
      return () => clearTimeout(timer);
    }
    wasPending.current = pending;
  }, [pending]);

  return (
    <button type="submit" disabled={pending} className={className} aria-live="polite">
      {pending ? (
        pendingLabel
      ) : saved ? (
        <>
          <Check aria-hidden className="mr-1 inline size-4 align-[-2px]" strokeWidth={2} />
          {doneLabel}
        </>
      ) : (
        children
      )}
    </button>
  );
}
