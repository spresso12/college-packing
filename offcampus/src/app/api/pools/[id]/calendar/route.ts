// GET /api/pools/<id>/calendar -> an .ics file for this ride ("Add to calendar"
// → Apple). Only approved riders in the pool can get it: it has the meeting spot.
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser, isProfileComplete } from "@/lib/session";
import { poolInclude } from "@/lib/pools";
import { icsFile } from "@/lib/calendar";
import { rideEventFor } from "@/lib/ride-event";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user || !isProfileComplete(user)) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const pool = await prisma.pool.findFirst({ where: { id, schoolId: user.schoolId }, include: poolInclude });
  if (!pool || !pool.members.some((m) => m.userId === user.id && m.status === "APPROVED")) {
    return NextResponse.json({ error: "Only riders in this pool can add it to a calendar." }, { status: 403 });
  }

  return new NextResponse(icsFile(rideEventFor(pool, user.school)), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      // "inline" lets iPhones show "Add to Calendar" straight away.
      "Content-Disposition": 'inline; filename="offcampus-ride.ics"',
      "Cache-Control": "no-store",
    },
  });
}
