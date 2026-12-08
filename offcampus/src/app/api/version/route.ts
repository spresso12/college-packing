// GET /api/version -> { version: "<id of the live deployment>" }
// The page checks this when you come back to it (see AutoUpdate.tsx), so
// phones pick up a new version of the site without a manual refresh.
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic"; // never cache this route

export function GET() {
  // Vercel sets these for each deployment; "dev" on your own computer.
  const version = process.env.VERCEL_DEPLOYMENT_ID ?? process.env.VERCEL_GIT_COMMIT_SHA ?? "dev";
  return NextResponse.json({ version }, { headers: { "Cache-Control": "no-store" } });
}
