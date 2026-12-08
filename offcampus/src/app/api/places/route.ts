// POST /api/places  { "q": "pinnacles" }  ->  { "results": [...] }
//
// The browser calls this while the student types a destination. We use POST
// (not ?q= in the URL) so searched addresses don't end up in server logs.
import { NextResponse } from "next/server";
import { getCurrentUser, isProfileComplete } from "@/lib/session";
import { searchPlaces, type PlaceResult } from "@/lib/geocode";

// Very simple in-memory limits. They reset when the server restarts and aren't
// shared between Vercel instances; proper rate limiting comes in Milestone 5.
const CACHE_MS = 10 * 60_000;
const cache = new Map<string, { at: number; results: PlaceResult[] }>();
const LIMIT_PER_MINUTE = 30;
const recentRequests = new Map<string, number[]>();

function overLimit(userId: string): boolean {
  const now = Date.now();
  const recent = (recentRequests.get(userId) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  recentRequests.set(userId, recent);
  return recent.length > LIMIT_PER_MINUTE;
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user || !isProfileComplete(user)) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as { q?: unknown };
  const q = typeof body.q === "string" ? body.q.trim().slice(0, 100) : "";
  if (q.length < 3) return NextResponse.json({ results: [] });

  if (overLimit(user.id)) {
    return NextResponse.json({ error: "Too many searches. Wait a minute and try again." }, { status: 429 });
  }

  const key = `${user.schoolId}:${q.toLowerCase()}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return NextResponse.json({ results: hit.results });

  try {
    const results = await searchPlaces(q, { lat: user.school.campusLat, lng: user.school.campusLng });
    cache.set(key, { at: Date.now(), results });
    return NextResponse.json({ results });
  } catch {
    return NextResponse.json({ error: "Place search is unavailable right now. Try a hotspot instead." }, { status: 502 });
  }
}
