"use client";
// "use client" = this component runs in the browser, so it can show
// a loading state and error messages without reloading the page.

import { startTransition, useActionState } from "react";
import { requestSignInLink, type SignInState } from "./actions";

export function SignInForm({ invite }: { invite: string }) {
  const [state, formAction, pending] = useActionState<SignInState, FormData>(requestSignInLink, undefined);

  // Submitting by hand (instead of <form action>) stops React from clearing the
  // email field when there's an error, so the student can just fix a typo.
  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => formAction(data));
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      {/* From an invite link (/join/CODE): remembered so we know who invited them. */}
      <input type="hidden" name="invite" value={invite} />
      <label className="label" htmlFor="email">
        School email
      </label>
      <input
        id="email"
        name="email"
        type="email"
        required
        autoComplete="email"
        inputMode="email"
        placeholder="you@stanford.edu"
        className="input"
      />
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      <button type="submit" disabled={pending} className="btn-primary w-full">
        {pending ? "Sending…" : "Email me a sign-in link"}
      </button>
    </form>
  );
}
