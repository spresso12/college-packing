// "Booking & paying" on the pool page (members only).
//
// Before booking:  everyone sees their share and confirms it. The booker
//                  picks Uber Split Fare or "pay me back", then taps Book it.
// After booking:   riders accept the Split Fare (or pay the booker), tap
//                  "I paid", and the booker confirms or reports who didn't.
import type { PoolWithMembers } from "@/lib/pools";
import { approvedMembers, shareFor } from "@/lib/pools";
import { formatRange } from "@/lib/cost";
import { formatDollars } from "@/lib/trips";
import { cashAppLink, formatPhone, lyftLink, splitFare, uberLink, venmoLink } from "@/lib/payments";
import {
  confirmPayment,
  confirmShare,
  flagUnpaid,
  markBooked,
  markPaid,
  setBooker,
  setSplitMethod,
  undoBooking,
  updateFare,
} from "../payment-actions";

type Props = {
  pool: PoolWithMembers;
  meId: string;
  myPhone: string | null; // to prefill the Split Fare phone box
  phones: Map<string, string>; // riders' shared numbers: only passed in for the booker
  campus: { lat: number; lng: number; label: string };
};

export function MoneyPanel({ pool, meId, myPhone, phones, campus }: Props) {
  const members = approvedMembers(pool);
  const trips = members.map((m) => m.trip!);
  const me = members.find((m) => m.userId === meId)!;
  const booker = members.find((m) => m.userId === pool.bookerId) ?? members[0];
  const isBooker = booker.userId === meId;
  const isOrganizer = pool.creatorId === meId;
  const bookerName = isBooker ? "You" : booker.user.firstName;
  const booked = pool.status === "BOOKED" || (pool.status === "COMPLETED" && pool.bookedAt !== null);
  const uberSplit = pool.splitMethod === "UBER_SPLIT_FARE";
  const name = (m: (typeof members)[number]) => (m.userId === meId ? "You" : m.user.firstName);

  // Estimated share per person, times the seats this rider takes.
  const perPerson = shareFor(trips, campus).perPerson;
  const myEstimate = { low: perPerson.low * me.trip!.partySize, high: perPerson.high * me.trip!.partySize };
  // Exact amounts once the booker has entered the real fare.
  const exact =
    pool.actualFareCents != null
      ? splitFare(pool.actualFareCents, members.map((m) => ({ userId: m.userId, partySize: m.trip!.partySize })), booker.userId)
      : null;
  const owed = (userId: string) => exact?.get(userId);

  // Where the car starts and ends, for the Uber/Lyft links.
  const place = { lat: pool.placeLat, lng: pool.placeLng, name: pool.placeName };
  const campusPoint = { lat: campus.lat, lng: campus.lng, name: campus.label };
  const start = pool.pickupLat != null && pool.pickupLng != null
    ? { lat: pool.pickupLat, lng: pool.pickupLng, name: pool.pickupSpot ?? "Pickup" }
    : pool.direction === "FROM_CAMPUS" ? campusPoint : place;
  const end = pool.direction === "FROM_CAMPUS" ? place : campusPoint;

  const waitingOn = members.filter((m) => !m.shareConfirmedAt);
  const canBook = members.length >= 2 && waitingOn.length === 0;
  const others = members.filter((m) => m.userId !== booker.userId);

  // A finished ride that nobody marked as booked here: nothing to track.
  if (pool.status === "COMPLETED" && !pool.bookedAt) {
    return (
      <section id="money" className="card text-sm text-slate-600">
        This ride wasn&apos;t marked as booked in OffCampus, so there are no payments to track here.
      </section>
    );
  }

  return (
    <section id="money" className="card scroll-mt-20 space-y-4 text-sm">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Booking &amp; paying</h2>
        <span className="text-xs text-slate-400">OffCampus never handles money</span>
      </div>

      {/* ── Who books, and how we split ── */}
      <div className="rounded-xl bg-slate-50 p-3">
        <p>
          <strong>{bookerName}</strong> {isBooker ? "book" : "books"} the ride.{" "}
          {uberSplit ? (
            <>
              {isBooker ? "You add" : `${booker.user.firstName} adds`} everyone to <strong>Uber Split Fare</strong>, so Uber
              charges each rider&apos;s card directly. Nobody has to pay anyone back.
            </>
          ) : (
            <>
              {isBooker ? "You pay" : `${booker.user.firstName} pays`} the whole fare and{" "}
              {isBooker ? "riders pay you" : "you pay them"} back with Venmo, Cash App or Zelle.
            </>
          )}
        </p>
        {uberSplit && !isBooker && (
          <p className="mt-1 text-xs text-amber-800">
            ⚠️ Accept the Split Fare invite in your Uber app before the ride ends. If you don&apos;t, Uber charges{" "}
            {booker.user.firstName} for your share.
          </p>
        )}
      </div>

      {!booked && isOrganizer && members.length > 1 && (
        <form action={setBooker} className="flex items-end gap-2">
          <input type="hidden" name="poolId" value={pool.id} />
          <div className="flex-1">
            <label className="text-xs font-medium text-slate-600" htmlFor="bookerId">Who books?</label>
            <select id="bookerId" name="bookerId" defaultValue={booker.userId} className="input py-2">
              {members.map((m) => <option key={m.userId} value={m.userId}>{name(m)}</option>)}
            </select>
          </div>
          <button type="submit" className="btn-secondary px-3 py-2">Change</button>
        </form>
      )}

      {!booked ? (
        <>
          {/* ── Step 1: everyone confirms their share ── */}
          <div className="space-y-2">
            <p className="font-medium">
              1. Confirm your share: about {formatRange(myEstimate)}
              {me.trip!.partySize > 1 && ` (${me.trip!.partySize} seats)`} <span className="font-normal text-slate-400">(estimate)</span>
            </p>
            {me.shareConfirmedAt ? (
              <p className="text-emerald-700">✓ You&apos;re in for your share.</p>
            ) : (
              <form action={confirmShare} className="space-y-2">
                <input type="hidden" name="poolId" value={pool.id} />
                {uberSplit && !isBooker && (
                  <>
                    <label className="text-xs font-medium text-slate-600" htmlFor="phone">
                      Your phone number (so {booker.user.firstName} can add you to Split Fare in Uber)
                    </label>
                    <input id="phone" name="phone" type="tel" required defaultValue={myPhone ? formatPhone(myPhone) : ""} placeholder="(650) 555-1234" className="input" />
                    <label className="flex items-start gap-2 text-xs text-slate-600">
                      <input type="checkbox" name="sharePhone" required className="mt-0.5" />
                      Share my number with {booker.user.firstName} for this pool only. Other riders won&apos;t see it.
                    </label>
                  </>
                )}
                <button type="submit" className="btn-primary w-full py-2">
                  I&apos;m in for about {formatRange(myEstimate)}
                </button>
              </form>
            )}
            <ul className="space-y-0.5 text-xs text-slate-600">
              {members.map((m) => (
                <li key={m.id}>
                  {m.shareConfirmedAt ? "✅" : "⏳"} {name(m)}{" "}
                  {m.shareConfirmedAt ? "confirmed" : m.userId === meId ? "haven't confirmed yet" : "hasn't confirmed yet"}
                </li>
              ))}
            </ul>
          </div>

          {/* ── Booker: how to split ── */}
          {isBooker && (
            <details className="rounded-xl border border-slate-200 p-3">
              <summary className="cursor-pointer font-semibold text-indigo-700">Change how we split</summary>
              <form action={setSplitMethod} className="mt-3 space-y-2">
                <input type="hidden" name="poolId" value={pool.id} />
                <label className="flex items-start gap-2">
                  <input type="radio" name="method" value="UBER_SPLIT_FARE" defaultChecked={uberSplit} className="mt-1" />
                  <span>
                    <strong>Uber Split Fare</strong> (recommended). Uber charges each rider. Riders share their phone number with you so
                    you can add them.
                  </span>
                </label>
                <label className="flex items-start gap-2">
                  <input type="radio" name="method" value="PAY_BOOKER" defaultChecked={!uberSplit} className="mt-1" />
                  <span>
                    <strong>Pay me back.</strong> You pay the whole fare (Uber or Lyft) and riders send you their share. Add at least one:
                  </span>
                </label>
                <div className="grid gap-2 pl-6">
                  <input name="venmo" defaultValue={pool.payVenmo ?? ""} placeholder="Venmo username, e.g. @Maya-Lee" className="input py-2" aria-label="Venmo username" />
                  <input name="cashtag" defaultValue={pool.payCashtag ? `$${pool.payCashtag}` : ""} placeholder="Cash App $cashtag" className="input py-2" aria-label="Cash App cashtag" />
                  <input name="zelle" defaultValue={pool.payZelle ?? ""} placeholder="Zelle email or phone" className="input py-2" aria-label="Zelle email or phone" />
                  <p className="hint">Only riders in this pool see these.</p>
                </div>
                <button type="submit" className="btn-secondary w-full py-2">Save</button>
                <p className="hint">Changing this asks everyone to confirm their share again.</p>
              </form>
            </details>
          )}

          {/* ── Step 2: the booker books ── */}
          <div className="space-y-2">
            <p className="font-medium">2. {isBooker ? "Book it" : `${booker.user.firstName} books it`}</p>
            {!canBook ? (
              <p className="text-slate-600">
                {members.length < 2
                  ? "Waiting for at least one more rider."
                  : `Waiting for ${listNames(waitingOn.map((m) => (m.userId === meId ? "you" : m.user.firstName ?? "someone")))} to confirm.`}{" "}
                {isBooker && "The Book it buttons unlock when everyone has confirmed."}
              </p>
            ) : !isBooker ? (
              <p className="text-slate-600">Everyone&apos;s confirmed. {booker.user.firstName} can book now.</p>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <a href={uberLink(start, end)} target="_blank" rel="noreferrer" className="btn-primary bg-black py-2 hover:bg-slate-800">
                    Open Uber
                  </a>
                  <a href={lyftLink(start, end)} target="_blank" rel="noreferrer" className={`btn-secondary py-2 ${uberSplit ? "pointer-events-none opacity-40" : ""}`} aria-disabled={uberSplit}>
                    Open Lyft
                  </a>
                </div>
                <p className="hint">
                  The app opens with {start.name} → {end.name} filled in.
                  {trips.reduce((n, t) => n + t.largeBags, 0) >= 3 && " That's a lot of suitcases: pick UberXL if the regular car looks too small."}
                  {uberSplit && " Split Fare is an Uber feature, so book with Uber."}
                </p>
                {uberSplit && (
                  <ol className="list-decimal space-y-1 rounded-xl bg-amber-50 p-3 pl-7 text-xs text-amber-900">
                    <li>Request the ride in Uber.</li>
                    <li>Swipe up, tap your payment method, then <strong>Split Fare</strong>.</li>
                    <li>
                      Add:{" "}
                      {others.map((m, i) => (
                        <span key={m.id}>
                          {i > 0 && ", "}
                          <strong>{m.user.firstName}</strong> {phones.get(m.userId) ? formatPhone(phones.get(m.userId)!) : "(no number shared)"}
                        </span>
                      ))}
                    </li>
                    <li>They have to accept before the ride ends, or Uber charges you their share. You can report anyone who doesn&apos;t.</li>
                  </ol>
                )}
                <form action={markBooked} className="space-y-2">
                  <input type="hidden" name="poolId" value={pool.id} />
                  <label className="text-xs font-medium text-slate-600" htmlFor="fare">
                    Fare shown in the app {uberSplit ? "(optional)" : "(needed so riders know exactly what to send)"}
                  </label>
                  <div className="relative">
                    <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-500">$</span>
                    <input id="fare" name="fare" inputMode="decimal" required={!uberSplit} placeholder="58.40" className="input pl-7" />
                  </div>
                  <button type="submit" className="btn-primary w-full py-2">I booked it</button>
                </form>
              </div>
            )}
          </div>
        </>
      ) : (
        <>
          {/* ── After booking ── */}
          <p className="rounded-xl bg-emerald-50 p-3 text-emerald-900">
            ✅ Booked{pool.actualFareCents != null && <> · <strong>{formatDollars(pool.actualFareCents)}</strong> total</>}.
            {uberSplit ? " Paid through Uber Split Fare." : ` Pay ${isBooker ? "you" : booker.user.firstName} back below.`}
          </p>

          {!isBooker && (
            <div className="space-y-2">
              {me.paymentFlaggedAt && (
                <p className="rounded-xl bg-red-50 p-3 text-red-800">
                  {booker.user.firstName} reported that your share hasn&apos;t arrived, and your reliability score went down. Pay now
                  and ask them to tap &ldquo;Got it&rdquo; to restore it.
                </p>
              )}
              <p className="font-medium">
                Your share: {owed(meId) != null ? formatDollars(owed(meId)!) : `about ${formatRange(myEstimate)}`}
              </p>
              {me.paymentConfirmedAt ? (
                <p className="text-emerald-700">✓ {booker.user.firstName} confirmed your payment. You&apos;re all set.</p>
              ) : me.paidAt && !me.paymentFlaggedAt ? (
                <p className="text-slate-600">✓ You said you paid. Waiting for {booker.user.firstName} to confirm.</p>
              ) : (
                <>
                  {uberSplit ? (
                    <p className="text-slate-600">
                      Open your Uber app and accept the <strong>Split Fare</strong> invite from {booker.user.firstName}.
                    </p>
                  ) : (
                    <PayButtons pool={pool} cents={owed(meId)} bookerName={booker.user.firstName ?? "the booker"} />
                  )}
                  <form action={markPaid}>
                    <input type="hidden" name="poolId" value={pool.id} />
                    <button type="submit" className="btn-primary w-full py-2">
                      {uberSplit ? "I accepted the Split Fare" : "I paid my share"}
                    </button>
                  </form>
                </>
              )}
            </div>
          )}

          {/* Everyone can see who has paid; the booker can confirm or report. */}
          <ul className="space-y-2">
            {others.map((m) => {
              const status = m.paymentConfirmedAt
                ? "✅ paid"
                : m.paymentFlaggedAt
                  ? "🚩 reported as unpaid"
                  : m.paidAt
                    ? m.userId === meId ? "🕓 you said you paid" : "🕓 says they paid"
                    : m.userId === meId ? "⏳ you haven't paid yet" : "⏳ hasn't paid yet";
              return (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-2">
                  <span>
                    <strong>{name(m)}</strong>
                    {owed(m.userId) != null && ` · ${formatDollars(owed(m.userId)!)}`} · {status}
                  </span>
                  {isBooker && !m.paymentConfirmedAt && (
                    <span className="flex gap-2">
                      <form action={confirmPayment}>
                        <input type="hidden" name="poolId" value={pool.id} />
                        <input type="hidden" name="memberId" value={m.id} />
                        <button type="submit" className="btn-secondary px-2 py-1 text-xs">Got it</button>
                      </form>
                      {!m.paymentFlaggedAt && pool.windowStart <= new Date() && (
                        <form action={flagUnpaid}>
                          <input type="hidden" name="poolId" value={pool.id} />
                          <input type="hidden" name="memberId" value={m.id} />
                          <button type="submit" className="btn-secondary border-red-300 px-2 py-1 text-xs text-red-700">Didn&apos;t pay</button>
                        </form>
                      )}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          {isBooker && (
            <p className="hint">
              Tap &ldquo;Got it&rdquo; when a payment arrives. If someone never pays, tap &ldquo;Didn&apos;t pay&rdquo; once the ride has
              started: their reliability score drops, and other students see it.
            </p>
          )}

          {isBooker && (
            <details className="rounded-xl border border-slate-200 p-3">
              <summary className="cursor-pointer text-sm font-semibold text-slate-700">Fix the fare or undo the booking</summary>
              <form action={updateFare} className="mt-3 flex gap-2">
                <input type="hidden" name="poolId" value={pool.id} />
                <input name="fare" inputMode="decimal" required placeholder="Final fare, e.g. 61.20" className="input flex-1 py-2" aria-label="Final fare" />
                <button type="submit" className="btn-secondary px-3 py-2">Update</button>
              </form>
              <form action={undoBooking} className="mt-3">
                <input type="hidden" name="poolId" value={pool.id} />
                <button type="submit" className="btn-secondary w-full border-red-300 py-2 text-red-700">
                  The booking fell through: reopen the pool
                </button>
              </form>
            </details>
          )}
        </>
      )}
    </section>
  );
}

/** Venmo / Cash App / Zelle buttons for paying the booker back. */
function PayButtons({ pool, cents, bookerName }: { pool: PoolWithMembers; cents: number | undefined; bookerName: string }) {
  const note = `OffCampus ride to ${pool.placeName}`;
  if (cents == null) {
    return <p className="text-slate-600">Waiting for {bookerName} to enter the fare.</p>;
  }
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        {pool.payVenmo && (
          <a href={venmoLink(pool.payVenmo, cents, note)} target="_blank" rel="noreferrer" className="btn-secondary py-2">
            Pay with Venmo
          </a>
        )}
        {pool.payCashtag && (
          <a href={cashAppLink(pool.payCashtag, cents)} target="_blank" rel="noreferrer" className="btn-secondary py-2">
            Pay with Cash App
          </a>
        )}
      </div>
      {pool.payZelle && (
        <p className="text-xs text-slate-600">
          Zelle: in your bank app, send <strong>{formatDollars(cents)}</strong> to <strong>{formatPhone(pool.payZelle)}</strong>.
        </p>
      )}
      <p className="hint">These open the payment app with the amount filled in. You still tap Pay there.</p>
    </div>
  );
}

/** ["you", "Priya", "Sam"] -> "you, Priya and Sam" */
function listNames(names: string[]): string {
  return names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}
