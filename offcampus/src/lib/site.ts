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
