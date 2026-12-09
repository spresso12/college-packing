"use client";
// Report someone you rode with. Only reliability problems, each with a fixed
// change to their reliability score (the server applies it: safety/actions.ts).
import { startTransition, useActionState } from "react";
import { submitReport, type ReportState } from "@/app/safety/actions";

const REASONS = [
  ["no_show", "Didn't show up", "−50 reliability points"],
  ["late", "Was late", "−20 reliability points"],
  ["unpaid", "Didn't pay their share", "Their reliability score goes to 0"],
] as const;

type Props = { userId: string; poolId: string };

export function ReportForm({ userId, poolId }: Props) {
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

      <fieldset className="space-y-2">
        <legend className="label">What happened?</legend>
        {REASONS.map(([value, label, effect]) => (
          <label key={value} className="flex items-start gap-2 rounded-xl border border-stone-200 p-3 text-sm">
            <input type="radio" name="reason" value={value} required className="mt-1" />
            <span>
              <span className="font-medium text-stone-900">{label}</span>
              <span className="block text-stone-600">{effect}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <div>
        <label className="label" htmlFor="details">
          Comment <span className="font-normal text-stone-600">(optional)</span>
        </label>
        <textarea id="details" name="details" rows={3} maxLength={500} className="input" placeholder="Anything we should know?" />
      </div>

      {state?.error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
      <button type="submit" disabled={pending} className="btn-primary w-full">
        {pending ? "Sending…" : "Send report"}
      </button>
    </form>
  );
}
