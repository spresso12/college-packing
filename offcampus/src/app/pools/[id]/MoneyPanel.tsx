import Link from "next/link";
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
import { canSendTo, payBackWorks, paysBookerDirectly, possibleBookers, uberSplitWorks } from "@/lib/pay-paths";
import {
  confirmPayment,
  flagUnpaid,
  markBooked,
  markPaid,
  savePayHandles,
  setPayDirect,
  setSplitMethod,
  sharePhoneWithBooker,
  undoBooking,
  updateFare,
} from "../payment-actions";
import { Banknote, Car, Check, CircleCheck, CreditCard, Timer, TriangleAlert } from "lucide-react";
import { Ico } from "@/components/icons";
import { PayHandleField } from "./PayHandleField";

type Props = {
  pool: PoolWithMembers;
  meId: string;
  myPhone: string | null; // to prefill the Split Fare phone box
  phones: Map<string, string>; // riders' shared numbers: only passed in for the booker
  // The booker's Venmo / Cash App / Zelle from an earlier ride, to prefill the boxes.
  savedHandles?: { payVenmo: string | null; payCashtag: string | null; payZelle: string | null } | null;
  campus: { lat: number; lng: number; label: string };
};

export function MoneyPanel({ pool, meId, myPhone, phones, savedHandles, campus }: Props) {
  const members = approvedMembers(pool);
  const trips = members.map((m) => m.trip!);
  const me = members.find((m) => m.userId === meId)!;
  const booker = members.find((m) => m.userId === pool.bookerId) ?? members[0];
  const isBooker = booker.userId === meId;
  const bookerName = isBooker ? "You" : booker.user.firstName;
  const booked = pool.status === "BOOKED" || (pool.status === "COMPLETED" && pool.bookedAt !== null);
  const everyoneUber = members.every((m) => m.user.payApps.includes("UBER"));
  const riderUsers = members.filter((m) => m.userId !== booker.userId).map((m) => m.user);
  // Uber Split Fare needs the booker to have Uber; riders without Uber pay the
  // booker directly. If it can't work, it's "pay me back" (syncPool switches the
  // pool too; this covers pools that haven't synced yet).
  const splitWorks = uberSplitWorks(booker.user, riderUsers);
  const backWorks = payBackWorks(booker.user, riderUsers);
  const uberSplit = pool.splitMethod === "UBER_SPLIT_FARE" && (booked || splitWorks);
  // Stuck: nobody here can be paid by everyone else (e.g. one rider only has
  // Uber, the other has no Uber). Someone has to add an app in their profile.
  const stuck = !booked && members.length >= 2 && possibleBookers(members.map((m) => m.user)).length === 0;
  // Riders who pay the booker outside Uber: no Uber, or they chose to.
  const paysDirect = (m: (typeof members)[number]) => paysBookerDirectly({ payApps: m.user.payApps, payDirect: m.payDirect });
  const name = (m: (typeof members)[number]) => (m.userId === meId ? "You" : m.user.firstName);

  // Estimated share per person, times the seats this rider takes.
  const perPerson = shareFor(trips, campus, pool.carSize).perPerson;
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

  const atSpot = members.filter((m) => m.atMeetingSpotAt);
  const everyoneHere = atSpot.length === members.length;

  const canBook = members.length >= 2;
  const others = members.filter((m) => m.userId !== booker.userId);
  // Split Fare rides: riders who'd rather pay the booker with Venmo / Cash App / Zelle.
  const directPayers = uberSplit ? others.filter(paysDirect) : [];
  const splitFareRiders = others.filter((m) => !paysDirect(m));
  // Do I send my share to the booker myself (not through Uber)?
  const iPayBooker = !isBooker && (!uberSplit || paysDirect(me));
  // Can I switch between Split Fare and paying directly? Needs both apps.
  // Riders without Uber (they pay the booker directly in a Split Fare ride).
  const noUber = others.filter((m) => !m.user.payApps.includes("UBER"));
  const iLackUber = noUber.some((m) => m.userId === meId);
  const canChooseDirect = uberSplit && !isBooker && me.user.payApps.includes("UBER") && canSendTo(me.user, booker.user);
  // What the booker's boxes start with: this ride's, or their last ride's.
  const handles = {
    venmo: pool.payVenmo ?? savedHandles?.payVenmo ?? "",
    cashtag: pool.payCashtag ?? savedHandles?.payCashtag ?? "",
    zelle: pool.payZelle ?? savedHandles?.payZelle ?? "",
  };
  const hasHandles = Boolean(pool.payVenmo || pool.payCashtag || pool.payZelle);
  // The booker must add one before booking if anyone pays them back.
  const needHandles = !hasHandles && (!uberSplit || directPayers.length > 0);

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
          {stuck ? null : uberSplit ? (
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
        {uberSplit && !isBooker && !paysDirect(me) && (
          <p className="mt-1 text-xs text-amber-800">
            <Ico as={TriangleAlert} className="mr-1" />Accept the Split Fare invite in your Uber app at the meeting spot, before you get in. If you don&apos;t, Uber
            charges {booker.user.firstName} for your share.
          </p>
        )}
        {pool.appSplitOnly && (
          <p className="mt-1 text-xs font-medium text-emerald-800"><Ico as={CreditCard} className="mr-1" />A rider asked to split in Uber only.</p>
        )}
        {/* How each rider said they can pay (from their profiles). */}
        <ul className="mt-2 space-y-0.5 border-t border-stone-200 pt-2 text-xs text-stone-600">
          {members.map((m) => (
            <li key={m.id}>
              <Ico as={m.user.payApps.includes("UBER") ? CreditCard : Banknote} className="mr-1" />{payAppsLabel(m.user.payApps) ? `${name(m)} can pay with ${payAppsLabel(m.user.payApps)}` : `${name(m)}: hasn't said how they pay`}
            </li>
          ))}
        </ul>
        {!everyoneUber && !booked && !uberSplit && !stuck && (
          <p className="mt-2 text-xs text-stone-500">Not everyone has Uber, so it&apos;s &ldquo;pay me back&rdquo; instead of Split Fare.</p>
        )}
        {!everyoneUber && !booked && uberSplit && (
          <p className="mt-2 text-xs text-stone-500">
            {listNames(noUber.map((m) => name(m) ?? "A rider"))} {noUber.length === 1 && !iLackUber ? "doesn't" : "don't"} have
            Uber, so {iLackUber ? "you" : "they"} pay {isBooker ? "you" : booker.user.firstName} back with Venmo, Cash App or
            Zelle. Everyone else uses Split Fare.
          </p>
        )}
      </div>

      {/* ── Nobody can be paid by everyone: explain and point to the fix ── */}
      {stuck && (
        <div className="rounded-xl border-2 border-amber-300 bg-amber-50 p-3 text-amber-900">
          <p className="font-semibold"><Ico as={TriangleAlert} className="mr-1" />You can&apos;t split this fare yet</p>
          <p className="mt-1 text-xs">
            Nobody here can be paid by everyone else: you don&apos;t share Uber (for Split Fare) or a payment app
            (Venmo, Cash App or Zelle). One of you needs to add one, for example Venmo, in your profile. The booker updates by itself.
          </p>
          <Link href="/profile#pay" className="btn-secondary mt-2 inline-block px-3 py-1.5 text-xs">Add a payment app</Link>
        </div>
      )}

      {!booked ? (
        <>
          <div className="space-y-2">
            {/* Split Fare: the booker adds riders by phone number in Uber. */}
            {uberSplit && !isBooker && !paysDirect(me) && !me.sharePhone && (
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
            {uberSplit && !isBooker && !paysDirect(me) && me.sharePhone && (
              <p className="text-xs text-emerald-700"><Ico as={Check} className="mr-1" />{booker.user.firstName} has your number for Split Fare.</p>
            )}
            {/* Not into Split Fare? Pay the booker back with Venmo / Cash App / Zelle. */}
            {canChooseDirect && (
              <form action={setPayDirect} className={me.payDirect ? "rounded-xl bg-stone-50 p-3 text-xs text-stone-700" : ""}>
                <input type="hidden" name="poolId" value={pool.id} />
                <input type="hidden" name="direct" value={me.payDirect ? "0" : "1"} />
                {me.payDirect && (
                  <p className="mb-2">
                    <Ico as={Banknote} className="mr-1" />You&apos;ll pay {booker.user.firstName} back with Venmo, Cash App or Zelle,
                    not Split Fare.
                  </p>
                )}
                <button type="submit" className="text-xs font-semibold text-brand-600 underline">
                  {me.payDirect ? "Use Uber Split Fare instead" : `Rather pay ${booker.user.firstName} with Venmo, Cash App or Zelle?`}
                </button>
              </form>
            )}
          </div>

          {/* ── Riders paying the booker back: the buttons, right away ── */}
          {iPayBooker && (
            <div className="space-y-2 rounded-xl bg-stone-50 p-3">
              <p className="font-medium">Pay {booker.user.firstName} back</p>
              <PayButtons pool={pool} cents={undefined} bookerName={booker.user.firstName ?? "the booker"} estimate={formatRange(myEstimate)} />
            </div>
          )}

          {/* ── Booker: where riders who pay directly send their share ── */}
          {isBooker && (
            <details open={needHandles} className={`rounded-xl border p-3 ${needHandles ? "border-brand-300 bg-brand-50/40" : "border-stone-200"}`}>
              <summary className="cursor-pointer font-semibold text-brand-700">
                {needHandles ? "Add your Venmo, Cash App or Zelle" : "Your Venmo, Cash App, Zelle"}
              </summary>
              <p className="mt-2 text-xs text-stone-600">
                {!uberSplit
                  ? "Riders pay you back with these. Add at least one."
                  : directPayers.length > 0
                  ? `${listNames(directPayers.map((m) => m.user.firstName ?? "A rider"))} will pay you back here instead of Split Fare.`
                  : "For riders who'd rather pay you back than use Split Fare."}
              </p>
              <form action={savePayHandles} className="mt-2 grid gap-2">
                <input type="hidden" name="poolId" value={pool.id} />
                <PayHandleField name="venmo" defaultValue={handles.venmo} placeholder="Venmo username, e.g. @Maya-Lee" />
                <PayHandleField name="cashtag" defaultValue={handles.cashtag ? `$${handles.cashtag}` : ""} placeholder="Cash App $cashtag" />
                <div className="flex items-center gap-2">
                  <input name="zelle" defaultValue={handles.zelle} placeholder="Zelle email or phone" className="input flex-1 py-2" aria-label="Zelle email or phone" />
                  <a href={ZELLE_HOME} target="_blank" rel="noreferrer" className="text-xs font-semibold whitespace-nowrap text-brand-600">Open Zelle ↗</a>
                </div>
                <p className="hint">Only riders in this pool see these.</p>
                <button type="submit" className="btn-secondary w-full py-2">Save</button>
              </form>
            </details>
          )}

          {/* ── Booker: how to split ── */}
          {isBooker && (
            <details className="rounded-xl border border-stone-200 p-3">
              <summary className="cursor-pointer font-semibold text-brand-700">Change how we split</summary>
              <form action={setSplitMethod} className="mt-3 space-y-2">
                <input type="hidden" name="poolId" value={pool.id} />
                <label className="flex items-start gap-2">
                  <input type="radio" name="method" value="UBER_SPLIT_FARE" defaultChecked={uberSplit} disabled={!splitWorks} className="mt-1" />
                  <span className={splitWorks ? "" : "text-stone-400"}>
                    <strong>Uber Split Fare.</strong> Uber charges each rider and shows who accepted. Riders share their number
                    with you so you can add them.
                    {!splitWorks && " Not available: some riders can't use it or pay you directly."}
                  </span>
                </label>
                <label className="flex items-start gap-2">
                  <input type="radio" name="method" value="PAY_BOOKER" defaultChecked={!uberSplit} disabled={!backWorks} className="mt-1" />
                  <span className={backWorks ? "" : "text-stone-400"}>
                    <strong>Pay me back.</strong> You pay the whole fare and riders send you their share with Venmo, Cash App or Zelle.
                    {!backWorks && " Not available: some riders don't share Venmo, Cash App or Zelle with you."}
                    {pool.appSplitOnly && (
                      <span className="block text-xs text-amber-800">A rider asked to split in Uber. If you switch, the pool chat tells everyone.</span>
                    )}
                  </span>
                </label>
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
                {everyoneHere && (
                  <p className="rounded-xl bg-emerald-50 p-2 text-xs text-emerald-900">Everyone is at the meeting spot. Book now.</p>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <a href={uberLink(start, end)} target="_blank" rel="noreferrer" className="btn-primary bg-black py-2 hover:bg-stone-800">
                    Open Uber
                  </a>
                  {/* Always available: compare prices and book whichever is cheaper. */}
                  <a href={lyftLink(start, end)} target="_blank" rel="noreferrer" className="btn-secondary py-2">
                    Open Lyft
                  </a>
                </div>
                {pool.carSize === "XL" && (
                  <p className="rounded-xl bg-stone-50 p-2 text-xs text-stone-700">
                    <Ico as={Car} className="mr-1" />Pick <strong>UberXL</strong> (or <strong>Lyft XL</strong>) in the app, so everyone fits.
                  </p>
                )}
                {uberSplit && (
                  <ol className="list-decimal space-y-1 rounded-xl bg-amber-50 p-3 pl-7 text-xs text-amber-900">
                    <li>Request the ride in Uber from the meeting spot.</li>
                    <li>Right away, swipe up, tap your payment method, then <strong>Split Fare</strong>.</li>
                    <li>
                      Add:{" "}
                      {splitFareRiders.length === 0 && "nobody (everyone pays you directly)"}
                      {splitFareRiders.map((m, i) => (
                        <span key={m.id}>
                          {i > 0 && ", "}
                          <strong>{m.user.firstName}</strong> {phones.get(m.userId) ? formatPhone(phones.get(m.userId)!) : "(no number shared)"}
                        </span>
                      ))}
                    </li>
                    {directPayers.length > 0 && (
                      <li>
                        Don&apos;t add {listNames(directPayers.map((m) => m.user.firstName ?? "them"))}: they pay you back with
                        Venmo, Cash App or Zelle.
                      </li>
                    )}
                    <li>
                      Everyone accepts <strong>before you get in</strong>. Then tap &ldquo;Got it&rdquo; for each rider here.
                    </li>
                  </ol>
                )}
                <form action={markBooked} className="space-y-2">
                  <input type="hidden" name="poolId" value={pool.id} />
                  {/* Uber Split Fare charges everyone itself, so no fare is needed.
                      "Pay me back" needs it: it's how riders know what to send. */}
                  {(!uberSplit || directPayers.length > 0) && (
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
            <Ico as={CircleCheck} className="mr-1" />Booked{pool.actualFareCents != null && <> · <strong>{formatDollars(pool.actualFareCents)}</strong> total</>}.
            {iPayBooker
              ? ` Pay ${booker.user.firstName} back below.`
              : uberSplit
                ? ` Paid through Uber Split Fare${isBooker && directPayers.length ? `, except ${listNames(directPayers.map((m) => m.user.firstName ?? "one rider"))}, who pay${directPayers.length === 1 ? "s" : ""} you directly` : ""}.`
                : " Riders pay you back below."}
          </p>
          {pool.status === "BOOKED" && (
            <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
              <Ico as={Timer} className="mr-1" /><strong>Pay before you get in the car.</strong>{" "}
              {iPayBooker || isBooker
                ? "Send your share now, while you're all together."
                : "Accept the Split Fare invite now."}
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
                <p className="text-emerald-700"><Ico as={Check} className="mr-1" />{booker.user.firstName} confirmed your payment.</p>
              ) : me.paidAt && !me.paymentFlaggedAt ? (
                <p className="text-stone-600"><Ico as={Check} className="mr-1" />You said you paid. Waiting for {booker.user.firstName} to confirm.</p>
              ) : (
                <>
                  {!iPayBooker ? (
                    <p className="text-stone-600">
                      Accept the <strong>Split Fare</strong> invite from {booker.user.firstName} in Uber, before you get in.
                    </p>
                  ) : (
                    <PayButtons pool={pool} cents={owed(meId)} bookerName={booker.user.firstName ?? "the booker"} />
                  )}
                  <form action={markPaid}>
                    <input type="hidden" name="poolId" value={pool.id} />
                    <button type="submit" className="btn-primary w-full py-2">
                      {iPayBooker ? "I paid my share" : "I accepted the Split Fare"}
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
                ? "paid"
                : m.paymentFlaggedAt
                  ? "reported as unpaid"
                  : m.paidAt
                    ? m.userId === meId ? "you said you paid" : "says they paid"
                    : m.userId === meId ? "you haven't paid yet" : "hasn't paid yet";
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
const ZELLE_HOME = "https://www.zellepay.com/";

/**
 * Venmo / Cash App / Zelle buttons for paying the booker back. Each one opens
 * the app with the booker's username filled in, and the amount too once the
 * fare is known (`cents`). Before that, `estimate` says roughly how much.
 */
function PayButtons({
  pool,
  cents,
  bookerName,
  estimate,
}: {
  pool: PoolWithMembers;
  cents: number | undefined;
  bookerName: string;
  estimate?: string;
}) {
  const note = `OffCampus ride to ${pool.placeName}`;
  if (!pool.payVenmo && !pool.payCashtag && !pool.payZelle) {
    return (
      <p className="text-xs text-stone-600">
        {bookerName} hasn&apos;t added their Venmo, Cash App or Zelle yet. The buttons show up here as soon as they do.
      </p>
    );
  }
  const amount = cents ?? null;
  return (
    <div className="space-y-2">
      <div className="grid gap-2 sm:grid-cols-2">
        {pool.payVenmo && (
          <a href={venmoLink(pool.payVenmo, amount, note)} target="_blank" rel="noreferrer" className="btn-secondary py-2">
            Pay @{pool.payVenmo} on Venmo
          </a>
        )}
        {pool.payCashtag && (
          <a href={cashAppLink(pool.payCashtag, amount)} target="_blank" rel="noreferrer" className="btn-secondary py-2">
            Pay ${pool.payCashtag} on Cash App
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
            In your bank app (or Zelle), send {cents != null ? <strong>{formatDollars(cents)}</strong> : "your share"} to{" "}
            <strong>{pool.payZelle.includes("@") ? pool.payZelle : formatPhone(pool.payZelle)}</strong>.
          </p>
        </div>
      )}
      <p className="hint">
        {cents != null
          ? `${bookerName}'s name and the amount are filled in. You still tap Pay in the app.`
          : `${bookerName}'s name is filled in. Your share is about ${estimate ?? "a few dollars"}; the exact amount fills in once ${bookerName} books and enters the fare.`}
      </p>
    </div>
  );
}

/** ["you", "Priya", "Sam"] -> "you, Priya and Sam" */
function listNames(names: string[]): string {
  return names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}
