"use client";

import Link from "next/link";
import { startTransition, useActionState } from "react";
import { saveProfile, type ProfileState } from "./actions";
import { PhotoPicker } from "./PhotoPicker";
import { BIO_MAX, GENDER_OPTIONS } from "@/lib/profile-options";

type Props = {
  classYears: string[];
  initial: {
    firstName: string;
    classYear: string;
    bio: string;
    gender: string;
    image: string | null;
    emergencyName: string;
    emergencyPhone: string;
  };
  needsAgeCheck: boolean;
  needsTerms: boolean;
};

export function ProfileForm({ classYears, initial, needsAgeCheck, needsTerms }: Props) {
  const [state, formAction, pending] = useActionState<ProfileState, FormData>(saveProfile, undefined);

  // We submit the form ourselves instead of using <form action={...}>.
  // Why: with `action`, React clears every field after submitting, so a student
  // who hits an error (e.g. forgot the photo) would have to retype everything.
  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => formAction(data));
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <PhotoPicker current={initial.image} />

      <div>
        <label className="label" htmlFor="firstName">First name</label>
        <input id="firstName" name="firstName" required maxLength={40} defaultValue={initial.firstName} className="input" />
        <p className="hint">Only your first name is shown to other students.</p>
      </div>

      <div>
        <label className="label" htmlFor="classYear">Class year</label>
        <select id="classYear" name="classYear" required defaultValue={initial.classYear} className="input">
          <option value="" disabled>Choose…</option>
          {classYears.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
      </div>

      <div>
        <label className="label" htmlFor="bio">Short bio <span className="font-normal text-slate-400">(optional)</span></label>
        <textarea id="bio" name="bio" rows={3} maxLength={BIO_MAX} defaultValue={initial.bio} className="input" placeholder="Major, dorm, where you usually travel…" />
      </div>

      <div>
        <label className="label" htmlFor="gender">Gender <span className="font-normal text-slate-400">(optional)</span></label>
        <select id="gender" name="gender" defaultValue={initial.gender} className="input">
          {GENDER_OPTIONS.map((g) => (
            <option key={g.value} value={g.value}>{g.label}</option>
          ))}
        </select>
        <p className="hint">Only used if you choose a same-gender pool. Never shown on your profile.</p>
      </div>

      <fieldset className="space-y-2">
        <legend className="label">
          Emergency contact <span className="font-normal text-slate-400">(optional, private)</span>
        </legend>
        <div className="grid grid-cols-2 gap-2">
          <input name="emergencyName" maxLength={60} defaultValue={initial.emergencyName} placeholder="Name" className="input" aria-label="Emergency contact name" />
          <input name="emergencyPhone" type="tel" maxLength={30} defaultValue={initial.emergencyPhone} placeholder="Phone" className="input" aria-label="Emergency contact phone" />
        </div>
        <p className="hint">Never shown to other students. On ride day, you can text them a link to follow your trip.</p>
      </fieldset>

      {needsAgeCheck && (
        <div>
          <label className="label" htmlFor="birthDate">Date of birth</label>
          <input id="birthDate" name="birthDate" type="date" required className="input" />
          <p className="hint">OffCampus is 18+. We check your age once and don&apos;t store your birth date.</p>
        </div>
      )}

      {needsTerms && (
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="acceptTerms" required className="mt-1" />
          <span>
            I&apos;m 18 or older and agree to the <Link href="/terms" className="underline" target="_blank">Terms</Link>,{" "}
            <Link href="/privacy" className="underline" target="_blank">Privacy Policy</Link> and{" "}
            <Link href="/guidelines" className="underline" target="_blank">Community Guidelines</Link>. I understand
            OffCampus only helps students coordinate and does not provide rides.
          </span>
        </label>
      )}

      {state?.error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
      {state?.saved && <p className="rounded-xl bg-green-50 p-3 text-sm text-green-700">Profile saved.</p>}

      <button type="submit" disabled={pending} className="btn-primary w-full">
        {pending ? "Saving…" : "Save profile"}
      </button>
    </form>
  );
}
