"use client";

import { startTransition, useActionState } from "react";
import { submitReport, type ReportState } from "@/app/safety/actions";

const REASONS = [
  ["SAFETY", "I felt unsafe"],
  ["HARASSMENT", "Harassment or inappropriate messages"],
  ["NO_SHOW", "Didn't show up"],
  ["PAYMENT", "Didn't pay their share"],
  ["FAKE_ACCOUNT", "Fake account or not a student"],
  ["SPAM", "Spam or selling something"],
  ["OTHER", "Something else"],
] as const;

type Props = { userId: string; userName: string; poolId: string; messageId: string };

export function ReportForm({ userId, userName, poolId, messageId }: Props) {
  const [state, formAction, pending] = useActionState<ReportState, FormData>(submitReport, undefined);

  // Submit by hand so React doesn't clear the form if the server finds a problem.
  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => formAction(data));
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="poolId" value={poolId} />
      <input type="hidden" name="messageId" value={messageId} />

      <fieldset className="space-y-2">
        <legend className="label">What happened?</legend>
        {REASONS.map(([value, label]) => (
          <label key={value} className="flex items-center gap-2 text-sm">
            <input type="radio" name="reason" value={value} required /> {label}
          </label>
        ))}
      </fieldset>

      <div>
        <label className="label" htmlFor="details">
          Details <span className="font-normal text-stone-400">(optional)</span>
        </label>
        <textarea id="details" name="details" rows={4} maxLength={1000} className="input" placeholder="When and what happened?" />
      </div>

      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="alsoBlock" defaultChecked className="mt-0.5" />
        Also block {userName}. You won&apos;t see each other&apos;s trips, and if you&apos;re in a pool together you&apos;ll leave it
        (no penalty).
      </label>

      {state?.error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
      <button type="submit" disabled={pending} className="btn-primary w-full">
        {pending ? "Sending…" : "Send report"}
      </button>
    </form>
  );
}
