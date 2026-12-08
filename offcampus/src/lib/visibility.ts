// Which rides a student may see. Used by the ride board AND "Students near
// you", so both follow exactly the same rules:
//   - only your school, only open, listed, upcoming trips,
//   - never anyone you blocked (or who blocked you), nor suspended students,
//   - women-only rides only for women,
//   - "Uber Split Fare only" rides only for students with Uber.
import type { Prisma } from "@prisma/client";
import { approvedTrips, type PoolWithMembers } from "@/lib/pools";

type Viewer = { schoolId: string; gender: string | null; payApps: string[] };

/** The database filter for trips this student may see. */
export function visibleTripsWhere(viewer: Viewer, blocked: string[], now: Date): Prisma.TripWhereInput {
  return {
    schoolId: viewer.schoolId, // never show other schools' trips
    status: "OPEN",
    listed: true, // "joined someone's ride" trips aren't shown (see Trip.listed)
    latestDeparture: { gte: now }, // hide trips whose window has passed
    userId: { notIn: blocked },
    user: { status: { in: ["ACTIVE", "FLAGGED"] } }, // hide suspended/banned users
    AND: [
      // Women-only rides only show to women.
      { OR: viewer.gender === "WOMAN" ? [{ sameGenderOnly: false }, { riderGender: "WOMAN" }] : [{ sameGenderOnly: false }] },
      // "Uber Split Fare only" trips only show to students who'll split in Uber.
      ...(viewer.payApps.includes("UBER") ? [] : [{ appSplitOnly: false }]),
    ],
  };
}

/** May this student see (and join) this open pool? (Blocks are checked in openPools.) */
export function poolVisibleTo(viewer: Viewer, pool: PoolWithMembers): boolean {
  if (pool.sameGenderOnly && !(viewer.gender === "WOMAN" && approvedTrips(pool).every((t) => t.riderGender === "WOMAN"))) return false;
  if (pool.appSplitOnly && !viewer.payApps.includes("UBER")) return false;
  return true;
}
