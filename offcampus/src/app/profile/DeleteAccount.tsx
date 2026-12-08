"use client";
// The "Delete my account" box at the bottom of Profile. Folded away so
// nobody taps it by accident, and it asks you to type DELETE.
import { useActionState } from "react";
import { deleteAccount, type DeleteState } from "./delete-actions";

export function DeleteAccount() {
  const [state, action, pending] = useActionState<DeleteState, FormData>(deleteAccount, undefined);
  return (
    <details className="card text-sm">
      <summary className="cursor-pointer font-semibold text-red-700">Delete my account</summary>
      <form action={action} className="mt-3 space-y-3">
        <p className="text-stone-600">
          This cancels your upcoming trips, takes you out of your pools, and erases your name, photo, phone numbers and
          other profile details. It can&apos;t be undone.
        </p>
        <label className="label" htmlFor="confirm-delete">Type DELETE to confirm</label>
        <input id="confirm-delete" name="confirm" className="input" autoComplete="off" autoCapitalize="characters" />
        {state?.error && <p className="text-red-600">{state.error}</p>}
        <button type="submit" disabled={pending} className="btn-primary w-full bg-red-700 hover:bg-red-800">
          {pending ? "Deleting…" : "Delete my account"}
        </button>
      </form>
    </details>
  );
}
