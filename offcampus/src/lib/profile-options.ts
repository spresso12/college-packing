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
