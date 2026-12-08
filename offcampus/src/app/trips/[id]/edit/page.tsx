// Edit one of your own upcoming trips. Uses the same form as "Post a trip",
// filled in with the trip's current details.
import { placeMapQuery, spotNote, terminalSpots } from "@/lib/meetup";
import Link from "next/link";
import { shuttleOf } from "@/lib/shuttle";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireProfile } from "@/lib/session";
import { listHotspots } from "@/lib/hotspots";
import { payAppsLabel } from "@/lib/profile-options";
import { addDays, localDateString, localTimeString } from "@/lib/time";
import { MAX_DAYS_AHEAD } from "@/lib/trip-rules";
import { ACTIVE_POOL_STATUSES } from "@/lib/pools";
import { TripForm, type HotspotOption, type TripFormValues } from "../../new/TripForm";

export default async function EditTripPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireProfile();
  const { id } = await params;
  const tz = user.school.timezone;

  // Only your own trip, and only while it's still upcoming.
  const trip = await prisma.trip.findFirst({ where: { id, userId: user.id } });
  if (!trip) notFound();
  if (!["OPEN", "POOLED"].includes(trip.status) || trip.latestDeparture < new Date()) redirect(`/trips/${trip.id}`);

  // In a pool with other riders? Then the destination is locked, and a ride that's all set can't change.
  const pool = await prisma.pool.findFirst({
    where: { status: { in: [...ACTIVE_POOL_STATUSES] }, members: { some: { tripId: trip.id, status: "APPROVED" } } },
    select: { id: true, status: true, _count: { select: { members: { where: { status: "APPROVED" } } } } },
  });
  const inPoolWithOthers = Boolean(pool && pool._count.members >= 2);

  const [hotspots, campusSpots] = await Promise.all([
    listHotspots(user.schoolId),
    prisma.campusSpot.findMany({
      where: { schoolId: user.schoolId, isActive: true, hotspotId: null }, // campus spots only
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, meetNote: true, street: true },
    }),
  ]);
  const options: HotspotOption[] = hotspots.map((h) => ({
    id: h.id,
    name: h.name,
    address: h.address,
    category: h.category,
    servedByShuttle: h.servedByShuttle,
    terminals: h.terminals,
    terminalSpots: terminalSpots(h.slug),
    pickupSpot: h.meetingSpots[0] ? { name: h.meetingSpots[0].name, note: spotNote(h.meetingSpots[0]), map: placeMapQuery(h.slug) } : null,
    lat: h.lat,
    lng: h.lng,
  }));
  // A trip's hotspot may have been hidden since it was posted: keep it selectable.
  const hotspotStillListed = !trip.hotspotId || options.some((h) => h.id === trip.hotspotId);
  // Same for the campus meeting spot: if it was retired, show it as "Somewhere
  // else" with its old name filled in, instead of silently dropping it.
  const spotStillListed = !trip.campusSpotId || campusSpots.some((s) => s.id === trip.campusSpotId);
  const retiredSpot = spotStillListed
    ? null
    : await prisma.campusSpot.findUnique({ where: { id: trip.campusSpotId! }, select: { name: true } });

  // The trip's current details, in the form's format (school-local times).
  const initial: TripFormValues = {
    direction: trip.direction,
    place:
      trip.hotspotId && hotspotStillListed
        ? undefined
        : { publicName: trip.placeName, address: trip.placeAddress ?? "", lat: trip.placeLat, lng: trip.placeLng, km: 0 },
    date: localDateString(trip.earliestDeparture, tz),
    earliest: localTimeString(trip.earliestDeparture, tz),
    latest: localTimeString(trip.latestDeparture, tz),
    partySize: trip.partySize,
    largeBags: trip.largeBags,
    smallBags: trip.smallBags,
    airportTerminal: trip.airportTerminal ?? undefined,
    campusSpotId: spotStillListed ? (trip.campusSpotId ?? (trip.campusSpotNote ? "other" : "")) : "other",
    campusSpotNote: (spotStillListed ? trip.campusSpotNote : [retiredSpot?.name, trip.campusSpotNote].filter(Boolean).join(", ").slice(0, 80)) || undefined,
    notes: trip.notes ?? undefined,
    sameGenderOnly: trip.sameGenderOnly,
    appSplitOnly: trip.appSplitOnly,
    wantsXl: trip.wantsXl,
  };
  const today = localDateString(new Date(), tz);

  return (
    <div className="space-y-4 pt-4">
      <div>
        <Link href={`/trips/${trip.id}`} className="text-sm text-brand-600">← Your trip</Link>
        <h1 className="mt-1 text-2xl font-bold">Edit trip</h1>
      </div>
      {pool?.status === "BOOKED" && inPoolWithOthers ? (
        <div className="card text-sm text-stone-700">
          Your ride is all set, so this trip can&apos;t change. Message your pool in the{" "}
          <Link href={`/messages/${pool.id}`} className="font-semibold text-brand-600 underline">group chat</Link>.
        </div>
      ) : (
        <div className="card">
          <TripForm
            hotspots={options}
            campusSpots={campusSpots}
            payApps={user.payApps}
            payAppsText={payAppsLabel(user.payApps)}
            canWomenOnly={user.gender === "WOMAN"}
            hasGender={user.gender !== null}
            campusLabel={user.school.shortName}
            shuttle={shuttleOf(user.school)}
            // Don't block saving a trip that's for today.
            today={today < localDateString(trip.earliestDeparture, tz) ? today : localDateString(trip.earliestDeparture, tz)}
            maxDate={addDays(today, MAX_DAYS_AHEAD)}
            initialHotspotId={hotspotStillListed ? trip.hotspotId ?? undefined : undefined}
            initial={initial}
            editTripId={trip.id}
            placeLocked={inPoolWithOthers}
          />
        </div>
      )}
    </div>
  );
}
