"use client";
// Type the 8-character code from the sign-in email.
import { useActionState, useEffect } from "react";
import { enterSignInCode, type SignInState } from "../actions";

export function CodeForm() {
  const [state, action, pending] = useActionState<SignInState, FormData>(enterSignInCode, undefined);
  // Code looks right: open the sign-in address as a normal page load.
  useEffect(() => {
    if (state?.go) window.location.assign(state.go);
  }, [state]);
  return (
    <form action={action} className="card space-y-3 text-left">
      <label htmlFor="code" className="label">Or type the code</label>
      <input
        id="code"
        name="code"
        className="input text-center font-mono text-xl tracking-[0.3em] uppercase"
        placeholder="K7Q2MX4P"
        maxLength={40}
        autoComplete="one-time-code"
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
        required
      />
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      <button type="submit" disabled={pending || Boolean(state?.go)} className="btn-primary w-full">
        {pending ? "Checking…" : "Sign in"}
      </button>
    </form>
  );
}
