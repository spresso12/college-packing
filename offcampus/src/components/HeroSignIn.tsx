"use client";
// The front page's sign-in box: type your school email, tap the arrow, and
// you go straight to "Check your email" (same steps as the /signin page).
import { startTransition, useActionState } from "react";
import { ArrowRight } from "lucide-react";
import { requestSignInLink, type SignInState } from "@/app/signin/actions";

export function HeroSignIn({ domain }: { domain: string }) {
  const [state, formAction, pending] = useActionState<SignInState, FormData>(requestSignInLink, undefined);

  // Submitting by hand keeps the typed email if there's an error (to fix a typo).
  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => formAction(data));
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3 pt-4">
      <input type="hidden" name="invite" value="" />
      <label htmlFor="hero-email" className="block text-lg font-semibold text-white">
        Get started with your school email:
      </label>
      {/* White box with the button inside it, glowing so it's clearly where to start. */}
      <div className="flex items-center gap-1 rounded-xl bg-white p-1.5 shadow-lg shadow-black/30 ring-4 ring-white/30 focus-within:ring-white/60">
        <input
          id="hero-email"
          name="email"
          type="email"
          required
          autoComplete="email"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          placeholder={`you@${domain}`}
          className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-lg text-stone-900 outline-none placeholder:text-stone-400"
        />
        <button
          type="submit"
          disabled={pending}
          aria-label="Continue"
          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-brand-700 px-4 py-2.5 font-bold text-white transition hover:bg-brand-800 active:scale-[0.97] disabled:opacity-70"
        >
          {pending ? "Sending…" : "Go"}
          {!pending && <ArrowRight aria-hidden strokeWidth={2.25} className="size-5" />}
        </button>
      </div>
      {state?.error && (
        <p role="alert" className="rounded-lg bg-white/95 px-3 py-2 text-sm font-medium text-red-700">
          {state.error}
        </p>
      )}
    </form>
  );
}
