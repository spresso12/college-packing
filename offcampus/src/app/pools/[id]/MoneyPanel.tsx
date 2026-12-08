// "Booking & paying" on the pool page (members only).
//
// Before booking:  the app has already picked who books (chooseBooker in
//                  lib/pools.ts). Everyone sees their estimated share. For Uber
//                  Split Fare, riders share their number with the booker.
// After booking:   riders accept the Split Fare (or pay the booker) AT THE
//                  MEETING SPOT, before getting in the car, tap "I paid", and
//                  the booker confirms or reports who didn't.
import type { PoolWithMembers } from "@/lib/pools";
import { approvedMembers, shareFor } from "@/lib/pools";
import { formatRange } from "@/lib/cost";
import { formatDollars } from "@/lib/trips";
import { cashAppLink, formatPhone, lyftLink, splitFare, uberLink, venmoLink } from "@/lib/payments";
import { payAppsLabel } from "@/lib/profile-options";
import {
  confirmPayment,
  flagUnpaid,
  markBooked,
  markPaid,
  setSplitMethod,
  sharePhoneWithBooker,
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

  // Where the car goes, for the Uber/Lyft links. The pickup is the meeting
  // spot's curb point, so both pickup and drop-off are filled in. If no spot
  // is set yet, Uber/Lyft use the phone's current location instead.
  // Airports: name the drop-off terminal most riders picked, e.g. "SFO, Terminal 2".
  const terminals = trips.map((t) => t.airportTerminal).filter((t): t is string => Boolean(t));
  const topTerminal = terminals.sort((a, b) => terminals.filter((t) => t === b).length - terminals.filter((t) => t === a).length)[0];
  const place = {
    lat: pool.placeLat,
    lng: pool.placeLng,
    name: pool.direction === "FROM_CAMPUS" && topTerminal ? `${pool.placeName}, ${topTerminal}` : pool.placeName,
  };
  const campusPoint = { lat: campus.lat, lng: campus.lng, name: campus.label };
  const end = pool.direction === "FROM_CAMPUS" ? place : campusPoint;
  const start =
    pool.pickupLat != null && pool.pickupLng != null
      ? { lat: pool.pickupLat, lng: pool.pickupLng, name: pool.pickupSpot ?? "Meeting spot" }
      : ("current" as const);

  // Who can split in Uber? Split Fare only works if everyone can.
  const everyoneUber = members.every((m) => m.user.payApps.includes("UBER"));
  const noUber = members.filter((m) => !m.user.payApps.includes("UBER"));
  const atSpot = members.filter((m) => m.atMeetingSpotAt);
  const everyoneHere = atSpot.length === members.length;

  const canBook = members.length >= 2;
  const others = members.filter((m) => m.userId !== booker.userId);

  // A finished ride that nobody marked as booked here: nothing to track.
  if (pool.status === "COMPLETED" && !pool.bookedAt) {
    return (
      <section id="money" className="card text-sm text-stone-600">
        This ride wasn&apos;t marked as booked, so there are no payments to track.
      </section>
    );
  }

  return (
    <section id="money" className="card scroll-mt-20 space-y-4 text-sm">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Booking &amp; paying</h2>
        <span className="text-xs text-stone-400">OffCampus never handles money</span>
      </div>

      {/* ── Who books, and how we split ── */}
      <div className="rounded-xl bg-stone-50 p-3">
        <p>
          <strong>{bookerName}</strong> {isBooker ? "book" : "books"} the ride{" "}
          <span className="text-xs text-stone-500">(picked by OffCampus)</span>.{" "}
          {uberSplit ? (
            <>
              {isBooker ? "You add" : `${booker.user.firstName} adds`} everyone to <strong>Uber Split Fare</strong>, so Uber
              charges each rider directly.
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
            ⚠️ Accept the Split Fare invite in your Uber app at the meeting spot, before you get in. If you don&apos;t, Uber
            charges {booker.user.firstName} for your share.
          </p>
        )}
        {pool.appSplitOnly && (
          <p className="mt-1 text-xs font-medium text-emerald-800">💳 A rider asked to split in Uber only.</p>
        )}
        {/* How each rider said they can pay (from their profiles). */}
        <ul className="mt-2 space-y-0.5 border-t border-stone-200 pt-2 text-xs text-stone-600">
          {members.map((m) => (
            <li key={m.id}>
              {m.user.payApps.includes("UBER") ? "💳" : "💸"} {name(m)}: {payAppsLabel(m.user.payApps) || "hasn't said"}
            </li>
          ))}
        </ul>
        {uberSplit && !everyoneUber && !booked && (
          <p className="mt-2 text-xs font-medium text-red-700">
            {listNames(noUber.map((m) => (m.userId === meId ? "you" : m.user.firstName ?? "someone")))}{" "}
            {noUber.length === 1 && noUber[0].userId !== meId ? "doesn't" : "don't"} have Uber, so Split Fare can&apos;t include{" "}
            {noUber.length === 1 && noUber[0].userId !== meId ? "them" : "everyone"}.{" "}
            {isBooker ? "Switch to \"pay me back\" below." : `${bookerName} should switch to "pay me back".`}
          </p>
        )}
      </div>

      {!booked ? (
        <>
          <div className="space-y-2">
            {/* Split Fare: the booker adds riders by phone number in Uber. */}
            {uberSplit && !isBooker && !me.sharePhone && (
              <form action={sharePhoneWithBooker} className="space-y-2 rounded-xl bg-stone-50 p-3">
                <input type="hidden" name="poolId" value={pool.id} />
                <label className="text-xs font-medium text-stone-600" htmlFor="phone">
                  Your phone number, so {booker.user.firstName} can add you to Split Fare. Only {booker.user.firstName} sees it.
                </label>
                <div className="flex gap-2">
                  <input id="phone" name="phone" type="tel" required defaultValue={myPhone ? formatPhone(myPhone) : ""} placeholder="(650) 555-1234" className="input flex-1 py-2" />
                  <button type="submit" className="btn-secondary px-3 py-2">Share</button>
                </div>
              </form>
            )}
            {uberSplit && !isBooker && me.sharePhone && (
              <p className="text-xs text-emerald-700">✓ {booker.user.firstName} has your number for Split Fare.</p>
            )}
          </div>

          {/* ── Booker: how to split ── */}
          {isBooker && (
            <details className="rounded-xl border border-stone-200 p-3">
              <summary className="cursor-pointer font-semibold text-brand-700">Change how we split</summary>
              <form action={setSplitMethod} className="mt-3 space-y-2">
                <input type="hidden" name="poolId" value={pool.id} />
                <label className="flex items-start gap-2">
                  <input type="radio" name="method" value="UBER_SPLIT_FARE" defaultChecked={uberSplit} disabled={!everyoneUber} className="mt-1" />
                  <span className={everyoneUber ? "" : "text-stone-400"}>
                    <strong>Uber Split Fare.</strong> Uber charges each rider and shows who accepted. Riders share their number
                    with you so you can add them.
                    {!everyoneUber && " Not available: not everyone has Uber."}
                  </span>
                </label>
                <label className="flex items-start gap-2">
                  <input type="radio" name="method" value="PAY_BOOKER" defaultChecked={!uberSplit} className="mt-1" />
                  <span>
                    <strong>Pay me back.</strong> You pay the whole fare and riders send you their share. Add at least one:
                    {pool.appSplitOnly && (
                      <span className="block text-xs text-amber-800">A rider asked to split in Uber. If you switch, the pool chat tells everyone.</span>
                    )}
                  </span>
                </label>
                <div className="grid gap-2 pl-6">
                  {/* Each box has a link to the app, to look up your username. */}
                  <div className="flex items-center gap-2">
                    <input name="venmo" defaultValue={pool.payVenmo ?? ""} placeholder="Venmo username, e.g. @Maya-Lee" className="input flex-1 py-2" aria-label="Venmo username" />
                    <a href={VENMO_HOME} target="_blank" rel="noreferrer" className="text-xs font-semibold whitespace-nowrap text-brand-600">Open Venmo ↗</a>
                  </div>
                  <div className="flex items-center gap-2">
                    <input name="cashtag" defaultValue={pool.payCashtag ? `$${pool.payCashtag}` : ""} placeholder="Cash App $cashtag" className="input flex-1 py-2" aria-label="Cash App cashtag" />
                    <a href={CASH_APP_HOME} target="_blank" rel="noreferrer" className="text-xs font-semibold whitespace-nowrap text-brand-600">Open Cash App ↗</a>
                  </div>
                  <div className="flex items-center gap-2">
                    <input name="zelle" defaultValue={pool.payZelle ?? ""} placeholder="Zelle email or phone" className="input flex-1 py-2" aria-label="Zelle email or phone" />
                    <a href={ZELLE_HOME} target="_blank" rel="noreferrer" className="text-xs font-semibold whitespace-nowrap text-brand-600">Open Zelle ↗</a>
                  </div>
                  <p className="hint">Only riders in this pool see these.</p>
                </div>
                <button type="submit" className="btn-secondary w-full py-2">Save</button>
              </form>
            </details>
          )}

          {/* ── Step 2: the booker books ── */}
          <div className="space-y-2">
            <p className="font-medium">{isBooker ? "Book it" : `${booker.user.firstName} books it`}</p>
            {!canBook ? (
              <p className="text-stone-600">Waiting for at least one more rider.</p>
            ) : !isBooker ? (
              <p className="text-stone-600">
                {booker.user.firstName} books once you&apos;re all at the meeting spot ({atSpot.length} of {members.length} there).
              </p>
            ) : (
              <div className="space-y-3">
                <p className={`rounded-xl p-2 text-xs ${everyoneHere ? "bg-emerald-50 text-emerald-900" : "bg-stone-50 text-stone-700"}`}>
                  {everyoneHere
                    ? "✅ Everyone is at the meeting spot. Book now."
                    : `Meet first, then book: ${atSpot.length} of ${members.length} at the meeting spot.`}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <a href={uberLink(start, end)} target="_blank" rel="noreferrer" className="btn-primary bg-black py-2 hover:bg-stone-800">
                    Open Uber
                  </a>
                  {/* Always available: compare prices and book whichever is cheaper. */}
                  <a href={lyftLink(start, end)} target="_blank" rel="noreferrer" className="btn-secondary py-2">
                    Open Lyft
                  </a>
                </div>
                <p className="hint">
                  Opens with {start === "current" ? "your current location" : start.name} → {end.name} filled in.
                  {trips.reduce((n, t) => n + t.largeBags, 0) >= 3 && " Lots of suitcases: consider UberXL."}
                  {" "}Compare both and book the cheaper one.
                  {uberSplit && (
                    <>
                      {" "}Lyft can&apos;t split the fare: if you book Lyft, switch to <strong>Pay me back</strong> in
                      &ldquo;Change how we split&rdquo; above first, so riders know to pay you.
                    </>
                  )}
                </p>
                {uberSplit && (
                  <ol className="list-decimal space-y-1 rounded-xl bg-amber-50 p-3 pl-7 text-xs text-amber-900">
                    <li>Request the ride in Uber from the meeting spot.</li>
                    <li>Right away, swipe up, tap your payment method, then <strong>Split Fare</strong>.</li>
                    <li>
                      Add:{" "}
                      {others.map((m, i) => (
                        <span key={m.id}>
                          {i > 0 && ", "}
                          <strong>{m.user.firstName}</strong> {phones.get(m.userId) ? formatPhone(phones.get(m.userId)!) : "(no number shared)"}
                        </span>
                      ))}
                    </li>
                    <li>
                      Everyone accepts <strong>before you get in</strong>. Then tap &ldquo;Got it&rdquo; for each rider here.
                    </li>
                  </ol>
                )}
                <form action={markBooked} className="space-y-2">
                  <input type="hidden" name="poolId" value={pool.id} />
                  {/* Uber Split Fare charges everyone itself, so no fare is needed.
                      "Pay me back" needs it: it's how riders know what to send. */}
                  {!uberSplit && (
                    <>
                      <label className="text-xs font-medium text-stone-600" htmlFor="fare">
                        Fare shown in the app (so riders know what to send)
                      </label>
                      <div className="relative">
                        <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-stone-500">$</span>
                        <input id="fare" name="fare" inputMode="decimal" required placeholder="58.40" className="input pl-7" />
                      </div>
                    </>
                  )}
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
          {pool.status === "BOOKED" && (
            <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
              ⏱️ <strong>Pay before you get in the car.</strong>{" "}
              {uberSplit
                ? "Accept the Split Fare invite now."
                : "Send your share now, while you're all together."}
            </p>
          )}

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
                <p className="text-emerald-700">✓ {booker.user.firstName} confirmed your payment.</p>
              ) : me.paidAt && !me.paymentFlaggedAt ? (
                <p className="text-stone-600">✓ You said you paid. Waiting for {booker.user.firstName} to confirm.</p>
              ) : (
                <>
                  {uberSplit ? (
                    <p className="text-stone-600">
                      Accept the <strong>Split Fare</strong> invite from {booker.user.firstName} in Uber, before you get in.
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
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-stone-50 p-2">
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
                    </span>
                  )}
                  {isBooker && !m.paymentConfirmedAt && !m.paymentFlaggedAt && pool.windowStart <= new Date() && (
                    <details className="w-full text-xs">
                      <summary className="cursor-pointer font-medium text-red-700">Didn&apos;t pay?</summary>
                      <form action={flagUnpaid} className="mt-2 space-y-2">
                        <input type="hidden" name="poolId" value={pool.id} />
                        <input type="hidden" name="memberId" value={m.id} />
                        <textarea
                          name="note"
                          maxLength={500}
                          rows={2}
                          placeholder="What happened? (optional)"
                          className="input py-2 text-xs"
                          aria-label="What happened"
                        />
                        <p className="text-stone-500">Only moderators see this note. {m.user.firstName}&apos;s track record will show 1 unpaid share.</p>
                        <button type="submit" className="btn-secondary w-full border-red-300 py-1.5 text-red-700">
                          Report {m.user.firstName} for not paying
                        </button>
                      </form>
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
          {isBooker && (
            <p className="hint">
              Tap &ldquo;Got it&rdquo; when a payment arrives. Once the ride starts, &ldquo;Didn&apos;t pay?&rdquo; lowers their
              reliability, shows on their track record and blocks new rides until they settle up. Two in 90 days goes to a
              moderator.
            </p>
          )}

          {isBooker && (
            <details className="rounded-xl border border-stone-200 p-3">
              <summary className="cursor-pointer text-sm font-semibold text-stone-700">Fix the fare or undo the booking</summary>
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

// Where the "Open …" links go. Venmo and Cash App open their app on a phone;
// Zelle is inside most bank apps, and its site lists them.
const VENMO_HOME = "https://venmo.com/";
const CASH_APP_HOME = "https://cash.app/";
const ZELLE_HOME = "https://www.zellepay.com/";

/** Venmo / Cash App / Zelle buttons for paying the booker back. */
function PayButtons({ pool, cents, bookerName }: { pool: PoolWithMembers; cents: number | undefined; bookerName: string }) {
  const note = `OffCampus ride to ${pool.placeName}`;
  if (cents == null) {
    return <p className="text-stone-600">Waiting for {bookerName} to enter the fare.</p>;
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
        <div className="space-y-1">
          {/* Zelle has no "pay this person" link: it lives in your bank's app. */}
          <a href={ZELLE_HOME} target="_blank" rel="noreferrer" className="btn-secondary w-full py-2">
            Pay with Zelle
          </a>
          <p className="text-xs text-stone-600">
            In your bank app (or Zelle), send <strong>{formatDollars(cents)}</strong> to{" "}
            <strong>{pool.payZelle.includes("@") ? pool.payZelle : formatPhone(pool.payZelle)}</strong>.
          </p>
        </div>
      )}
      <p className="hint">The amount is filled in. You still tap Pay in the app.</p>
    </div>
  );
}

/** ["you", "Priya", "Sam"] -> "you, Priya and Sam" */
function listNames(names: string[]): string {
  return names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}
