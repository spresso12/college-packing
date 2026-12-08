// Choices shown on the profile form. Shared by the form (browser) and the
// server action (which re-checks everything: never trust the browser).

/** e.g. in Dec 2026: ["2026", "2027", "2028", "2029", "2030", "Grad", "Other"] */
export function classYearOptions(now: Date = new Date()): string[] {
  const y = now.getFullYear();
  return [y, y + 1, y + 2, y + 3, y + 4].map(String).concat(["Grad", "Other"]);
}

export const GENDER_OPTIONS = [
  { value: "", label: "Prefer not to say" },
  { value: "WOMAN", label: "Woman" },
  { value: "MAN", label: "Man" },
  { value: "NONBINARY", label: "Non-binary" },
] as const;

export const BIO_MAX = 280;

// Photos are resized in the browser to 320×320 JPEG (~20–40 KB) before upload.
// We store them as data URLs for now. Before launch, move them to file storage
// (e.g. Vercel Blob) — see LAUNCH_CHECKLIST.md.
export const PHOTO_MAX_CHARS = 300_000;

export function isValidPhotoDataUrl(value: string): boolean {
  return /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value) && value.length <= PHOTO_MAX_CHARS;
}

/**
 * Ways a student can pay their share. Uber's Split Fare is the safest: each
 * rider's card is charged inside the Uber app, so the booker can see who
 * accepted before the ride ends. The others are pay-the-booker-back apps that
 * OffCampus can't check.
 */
export const PAY_APP_OPTIONS = [
  { value: "UBER", label: "Uber app", hint: "I'll accept Uber Split Fare", inApp: true },
  { value: "LYFT", label: "Lyft app", hint: "No in-app split, so I'll pay the booker back", inApp: false },
  { value: "VENMO", label: "Venmo", hint: "", inApp: false },
  { value: "CASH_APP", label: "Cash App", hint: "", inApp: false },
  { value: "ZELLE", label: "Zelle", hint: "", inApp: false },
] as const;

export type PayAppValue = (typeof PAY_APP_OPTIONS)[number]["value"];

/** "Uber, Venmo" */
/** "Lyft, Venmo, Cash App or Zelle": the apps someone CAN pay with (any one of them). */
export function payAppsLabel(apps: string[]): string {
  const names = PAY_APP_OPTIONS.filter((o) => apps.includes(o.value)).map((o) => o.label.replace(" app", ""));
  return names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} or ${names.at(-1)}`;
}
