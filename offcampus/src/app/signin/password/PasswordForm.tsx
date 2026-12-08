"use client";
// The owner's password box. Your phone's password manager can save it.
import { useActionState, useEffect } from "react";
import { enterPassword, type SignInState } from "../actions";

export function PasswordForm() {
  const [state, action, pending] = useActionState<SignInState, FormData>(enterPassword, undefined);
  // Right password: open the sign-in address as a normal page load, so the
  // sign-in cookie is saved properly (same as the code form).
  useEffect(() => {
    if (state?.go) window.location.assign(state.go);
  }, [state]);
  return (
    <form action={action} className="card space-y-3 text-left">
      <label htmlFor="password" className="label">Password</label>
      <input
        id="password"
        name="password"
        type="password"
        className="input"
        autoComplete="current-password"
        autoFocus
        required
      />
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      <button type="submit" disabled={pending || Boolean(state?.go)} className="btn-primary w-full">
        {pending ? "Checking…" : "Sign in"}
      </button>
    </form>
  );
}
