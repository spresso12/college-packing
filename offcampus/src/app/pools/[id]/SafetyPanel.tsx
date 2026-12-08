// Ride-day safety for pool members: check-ins and the share-status link.
import type { PoolWithMembers } from "@/lib/pools";
import { approvedMembers } from "@/lib/pools";
import { formatTime } from "@/lib/time";
import { shareLinkActive } from "@/lib/rides";
import { checkIn, startSharing, stopSharing } from "../ride-actions";

type Props = {
  pool: PoolWithMembers;
  meId: string;
  timeZone: string;
  siteUrl: string; // e.g. https://offcampus.app, for the share link
  emergencyContact: { name: string; phone: string } | null;
};

export function SafetyPanel({ pool, meId, timeZone, siteUrl, emergencyContact }: Props) {
  const members = approvedMembers(pool);
  const me = members.find((m) => m.userId === meId)!;
  const lateNight = pool.needsSafeRideCheckin;
  // Check-ins open 1 hour before the window starts.
  const checkInOpen = pool.windowStart.getTime() - Date.now() <= 3600_000;
  const shareUrl = me.shareToken ? `${siteUrl}/share/${me.shareToken}` : null;
  const linkWorks = shareLinkActive(pool);
  const smsBody = shareUrl ? `I'm taking a shared ride to ${pool.placeName} with other students. Follow my trip: ${shareUrl}` : "";

  return (
    <section id="safety" className={`card scroll-mt-20 space-y-3 text-sm ${lateNight ? "border-violet-300 bg-violet-50/40" : ""}`}>
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">{lateNight ? "🌙 Safe-ride check-in" : "Ride-day safety"}</h2>
        <span className="text-xs text-slate-400">In danger? Call 911</span>
      </div>
      {lateNight && (
        <p className="text-violet-900">
          This is a late-night or early-morning ride, so please check in when you&apos;re picked up and when you arrive.
        </p>
      )}

      {/* Check-ins */}
      {!checkInOpen ? (
        <p className="text-slate-600">Check-ins open an hour before the ride.</p>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <form action={checkIn}>
            <input type="hidden" name="poolId" value={pool.id} />
            <input type="hidden" name="step" value="pickedUp" />
            <button type="submit" disabled={Boolean(me.pickupConfirmedAt)} className="btn-secondary w-full py-2">
              {me.pickupConfirmedAt ? `✓ Picked up ${formatTime(me.pickupConfirmedAt, timeZone)}` : "🚗 I've been picked up"}
            </button>
          </form>
          <form action={checkIn}>
            <input type="hidden" name="poolId" value={pool.id} />
            <input type="hidden" name="step" value="arrived" />
            <button type="submit" disabled={Boolean(me.arrivedAt)} className="btn-primary w-full py-2">
              {me.arrivedAt ? `✓ Arrived ${formatTime(me.arrivedAt, timeZone)}` : "✅ I arrived safely"}
            </button>
          </form>
        </div>
      )}
      {checkInOpen && (
        <ul className="space-y-0.5 text-xs text-slate-600">
          {members.map((m) => (
            <li key={m.id}>
              {m.userId === meId ? "You" : m.user.firstName}:{" "}
              {m.arrivedAt ? "arrived ✅" : m.pickupConfirmedAt ? "picked up 🚗" : "not checked in yet"}
            </li>
          ))}
        </ul>
      )}

      {/* Share-status link */}
      <div className="space-y-2 border-t border-slate-100 pt-3">
        <p className="font-medium">Let a friend follow your trip</p>
        {!linkWorks ? (
          <p className="text-slate-600">This ride is over, so share links no longer work.</p>
        ) : shareUrl ? (
          <>
            <input readOnly value={shareUrl} className="input py-2 text-xs" aria-label="Your share link" />
            <div className="grid grid-cols-2 gap-2">
              {emergencyContact ? (
                <a href={`sms:${emergencyContact.phone}?&body=${encodeURIComponent(smsBody)}`} className="btn-secondary py-2">
                  Text {emergencyContact.name}
                </a>
              ) : (
                <a href={`sms:?&body=${encodeURIComponent(smsBody)}`} className="btn-secondary py-2">Text a friend</a>
              )}
              <form action={stopSharing}>
                <input type="hidden" name="poolId" value={pool.id} />
                <button type="submit" className="btn-secondary w-full py-2 text-red-700">Stop sharing</button>
              </form>
            </div>
            <p className="hint">
              Anyone with the link sees where you&apos;re going, the pickup time and spot, riders&apos; first names and your
              check-ins. No phone numbers. It stops working 12 hours after the ride.
            </p>
          </>
        ) : (
          <form action={startSharing}>
            <input type="hidden" name="poolId" value={pool.id} />
            <button type="submit" className="btn-secondary w-full py-2">🔗 Create my share link</button>
            {!emergencyContact && (
              <p className="hint mt-1">
                Tip: add an emergency contact in your <a href="/profile" className="text-indigo-600 underline">profile</a> to text it to
                them in one tap.
              </p>
            )}
          </form>
        )}
      </div>
    </section>
  );
}
