// The app's public address, for links in emails and push notifications.
//
// Set APP_URL in .env (e.g. "https://offcampus.app"). On Vercel, if it isn't
// set, we fall back to the production domain Vercel gives the project.
export function siteUrl(): string {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/+$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return "http://localhost:3000";
}

/** "/pools/abc" -> "https://offcampus.app/pools/abc" */
export function absoluteUrl(path: string): string {
  return `${siteUrl()}${path.startsWith("/") ? path : `/${path}`}`;
}

/**
 * Where people can reach you (shown in the Terms and Privacy Policy, and
 * needed for the App Store). Set SUPPORT_EMAIL in .env / Vercel.
 */
export function supportEmail(): string {
  return process.env.SUPPORT_EMAIL?.trim() || "support@offcampus.example.com";
}
