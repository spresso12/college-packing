"use server";
// Booking and paying: share your number for Split Fare, choose how to split, "I booked it",
// "I paid", and the booker's "got it" / "didn't pay".
//
// OffCampus never handles money. These actions only record what riders say,
// so that everyone can see who has paid, and a rider who never pays gets a
// lower reliability score that future matches can see.
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { SplitMethod } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireProfile, type CurrentUser } from "@/lib/session";
import { approvedMembers, poolInclude, syncPool } from "@/lib/pools";
import { postSystemMessage } from "@/lib/chat";
import { canSendTo, payBackWorks, paysBookerDirectly, uberSplitWorks } from "@/lib/pay-paths";
import { normalizeCashtag, normalizePhone, normalizeVenmo, normalizeZelle, parseDollars } from "@/lib/payments";
import { formatDollars } from "@/lib/trips";
import { flagIfRepeated, recordReliability, undoReliability } from "@/lib/reliability";
import { forMembers, queueNotifications } from "@/lib/notify";


function fail(poolId: string, code: string): never {
  redirect(`/pools/${poolId}?error=${code}#money`);
}


/**
 * Done: refresh the pool page in place. No redirect, so the page doesn't jump
 * back to the top and you stay where you clicked Save.
 */
function stay(poolId: string): void {
  revalidatePath(`/pools/${poolId}`);
}

/** True once the ride was booked (including after it's over), so riders can still pay up. */
function isBooked(pool: { status: string; bookedAt: Date | null }) {
  return pool.status === "BOOKED" || (pool.status === "COMPLETED" && pool.bookedAt !== null);
}

/** Loads a live (or finished) pool where `user` is an approved member. */
async function loadMemberPool(user: CurrentUser, poolId: string) {
  const pool = await prisma.pool.findFirst({
    where: { id: poolId, schoolId: user.schoolId, status: { in: ["OPEN", "FULL", "BOOKED", "COMPLETED"] } },
    include: poolInclude,
  });
  if (!pool) redirect("/trips");
  const me = pool.members.find((m) => m.userId === user.id && m.status === "APPROVED");
  if (!me) fail(poolId, "not_member");
  return { pool, me };
}

/**
 * For Uber Split Fare: a rider shares their phone number with the booker
 * (this pool only), so the booker can add them in Uber. Other riders never see it.
 */
export async function sharePhoneWithBooker(formData: FormData) {
  const user = await requireProfile();
  const poolId = String(formData.get("poolId") ?? "");
  const { pool, me } = await loadMemberPool(user, poolId);
  if (pool.status === "BOOKED" || pool.status === "COMPLETED") fail(poolId, "already_booked");
  const phone = normalizePhone(String(formData.get("phone") ?? ""));
  if (!phone) fail(poolId, "phone");

  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: user.id }, data: { phone } });
    await tx.poolMember.update({ where: { id: me.id }, data: { sharePhone: true } });
  });
  stay(poolId);
}

/**
 * The booker's Venmo / Cash App / Zelle from a form. Blank boxes are fine;
 * a box with something that doesn't look right fails with "handle".
 */
function readHandles(formData: FormData, poolId: string) {
  const venmo = String(formData.get("venmo") ?? "").trim();
  const cashtag = String(formData.get("cashtag") ?? "").trim();
  const zelle = String(formData.get("zelle") ?? "").trim();
  const handles = {
    payVenmo: venmo ? normalizeVenmo(venmo) : null,
    payCashtag: cashtag ? normalizeCashtag(cashtag) : null,
    payZelle: zelle ? normalizeZelle(zelle) : null,
  };
  if ((venmo && !handles.payVenmo) || (cashtag && !handles.payCashtag) || (zelle && !handles.payZelle)) fail(poolId, "handle");
  return handles;
}

/**
 * In an Uber Split Fare ride, a rider can pay the booker back with Venmo,
 * Cash App or Zelle instead (direct=1), or go back to Split Fare (direct=0).
 * The pool chat tells the booker, so they know who to add in Uber.
 */
export async function setPayDirect(formData: FormData) {
  const user = await requireProfile();
  const poolId = String(formData.get("poolId") ?? "");
  const { pool, me } = await loadMemberPool(user, poolId);
  if (pool.status === "BOOKED" || pool.status === "COMPLETED") fail(poolId, "already_booked");
  if (pool.bookerId === user.id) fail(poolId, "not_member");
  const direct = formData.get("direct") === "1";
  if (direct === me.payDirect) return stay(poolId);
  const bookerUser = pool.members.find((m) => m.userId === pool.bookerId)?.user;
  // Paying directly needs a shared Venmo / Cash App / Zelle; Split Fare needs Uber.
  if (direct && bookerUser && !canSendTo(user, bookerUser)) fail(poolId, "no_shared_app");
  if (!direct && !user.payApps.includes("UBER")) fail(poolId, "no_uber_me");

  const booker = bookerUser?.firstName ?? "the booker";
  await prisma.$transaction(async (tx) => {
    await tx.poolMember.update({ where: { id: me.id }, data: { payDirect: direct } });
    await postSystemMessage(
      tx,
      poolId,
      user.id,
      direct
        ? `${user.firstName} will pay ${booker} back with Venmo, Cash App or Zelle instead of Uber Split Fare.`
        : `${user.firstName} will use Uber Split Fare after all.`,
    );
  });
  stay(poolId);
}

/** The booker saves how riders can pay them back (any split method). */
export async function savePayHandles(formData: FormData) {
  const user = await requireProfile();
  const poolId = String(formData.get("poolId") ?? "");
  const { pool } = await loadMemberPool(user, poolId);
  if (pool.bookerId !== user.id) fail(poolId, "not_booker");
  const handles = readHandles(formData, poolId);
  if (!handles.payVenmo && !handles.payCashtag && !handles.payZelle) fail(poolId, "no_handle");
  await prisma.pool.update({ where: { id: poolId }, data: handles });
  stay(poolId);
}

/** The booker picks Uber Split Fare or "pay me back", plus their payment handles. */
export async function setSplitMethod(formData: FormData) {
  const user = await requireProfile();
  const poolId = String(formData.get("poolId") ?? "");
  const { pool } = await loadMemberPool(user, poolId);
  if (pool.bookerId !== user.id) fail(poolId, "not_booker");
  if (pool.status === "BOOKED" || pool.status === "COMPLETED") fail(poolId, "already_booked");

  const method: SplitMethod = formData.get("method") === "PAY_BOOKER" ? "PAY_BOOKER" : "UBER_SPLIT_FARE";
  // A rider may have asked for Uber only; the booker can still change their
  // mind. The chat message below tells everyone.
  // Split Fare needs the booker to have Uber (riders without it pay directly).
  // "Pay me back" needs every rider to share Venmo, Cash App or Zelle with the booker.
  const riders = approvedMembers(pool).filter((m) => m.userId !== user.id).map((m) => m.user);
  if (method === "UBER_SPLIT_FARE" && !uberSplitWorks(user, riders)) fail(poolId, "no_uber");
  if (method === "PAY_BOOKER" && !payBackWorks(user, riders)) fail(poolId, "no_pay_back");
  // Venmo / Cash App / Zelle are saved on their own (savePayHandles), so they
  // stay the same whichever way the fare is split.

  const changed = method !== pool.splitMethod;
  await prisma.$transaction(async (tx) => {
    await tx.pool.update({ where: { id: poolId }, data: { splitMethod: method } });
    if (changed) {
      const how = method === "UBER_SPLIT_FARE" ? "Uber Split Fare" : `paying ${user.firstName} back`;
      await postSystemMessage(tx, poolId, user.id, `${user.firstName} changed how we split the fare: ${how}.`);
    }
  });
  stay(poolId);
}

/** The booker booked the ride in Uber/Lyft. Locks the pool. */
export async function markBooked(formData: FormData) {
  const user = await requireProfile();
  const poolId = String(formData.get("poolId") ?? "");
  const { pool } = await loadMemberPool(user, poolId);
  if (pool.bookerId !== user.id) fail(poolId, "not_booker");
  if (pool.status === "BOOKED" || pool.status === "COMPLETED") fail(poolId, "already_booked");

  const members = approvedMembers(pool);
  if (members.length < 2) fail(poolId, "too_few");

  // The real fare: needed to work out exact "pay me back" amounts.
  const fareInput = String(formData.get("fare") ?? "").trim();
  const fare = fareInput ? parseDollars(fareInput) : null;
  if (fareInput && fare === null) fail(poolId, "fare");
  // Needed whenever someone pays the booker back: everyone in "pay me back",
  // or the riders who chose Venmo/Cash App/Zelle in a Split Fare ride.
  // Split Fare only if the booker has Uber and riders without it can pay directly
  // (older pools may not have switched yet).
  const others = members.filter((m) => m.userId !== user.id);
  const method: SplitMethod =
    pool.splitMethod === "UBER_SPLIT_FARE" && uberSplitWorks(user, others.map((m) => m.user)) ? "UBER_SPLIT_FARE" : "PAY_BOOKER";
  // Riders paying the booker outside Uber: no Uber, or they chose to.
  const directPayers =
    method === "UBER_SPLIT_FARE" ? others.filter((m) => paysBookerDirectly({ payApps: m.user.payApps, payDirect: m.payDirect })) : [];
  const paysBack = method === "PAY_BOOKER" || directPayers.length > 0;
  if (paysBack && fare === null) fail(poolId, "fare_needed");
  if (paysBack && !pool.payVenmo && !pool.payCashtag && !pool.payZelle) fail(poolId, "no_handle");

  await prisma.$transaction(async (tx) => {
    await tx.pool.update({ where: { id: poolId }, data: { status: "BOOKED", bookedAt: new Date(), actualFareCents: fare, splitMethod: method } });
    // Remember who pays directly, so the page stays the same after booking.
    if (directPayers.length > 0) {
      await tx.poolMember.updateMany({ where: { id: { in: directPayers.map((m) => m.id) } }, data: { payDirect: true } });
    }
    // The booker paid the fare, so their own share is settled.
    await tx.poolMember.updateMany({ where: { poolId, userId: user.id }, data: { paidAt: new Date(), paymentConfirmedAt: new Date() } });
    const total = fare !== null ? ` (${formatDollars(fare)} total)` : "";
    const next =
      method === "UBER_SPLIT_FARE"
        ? `Watch for the Split Fare invite in your Uber app and accept it before the ride ends.${directPayers.length ? " Paying directly? Use the buttons on this page." : ""}`
        : "Pay your share using the buttons on this page.";
    await postSystemMessage(tx, poolId, user.id, `${user.firstName} booked the ride${total}. ${next}`);
  });
  queueNotifications(
    forMembers(members.map((m) => m.userId), user.id, {
      type: "POOL_UPDATED",
      title: `Your ride to ${pool.placeName} is booked`,
      body: `${user.firstName} booked it. ${method === "UBER_SPLIT_FARE" ? "Accept the Split Fare invite in your Uber app." : "Open the pool to pay your share."}`,
      url: `/pools/${poolId}#money`,
    }),
  );
  redirect(`/pools/${poolId}?booked=1#money`);
}

/** The booker can fix the fare after booking (e.g. the final price changed). */
export async function updateFare(formData: FormData) {
  const user = await requireProfile();
  const poolId = String(formData.get("poolId") ?? "");
  const { pool } = await loadMemberPool(user, poolId);
  if (pool.bookerId !== user.id || !isBooked(pool)) fail(poolId, "not_booker");
  const fare = parseDollars(String(formData.get("fare") ?? ""));
  if (fare === null) fail(poolId, "fare");
  await prisma.$transaction(async (tx) => {
    await tx.pool.update({ where: { id: poolId }, data: { actualFareCents: fare } });
    await postSystemMessage(tx, poolId, user.id, `${user.firstName} updated the fare to ${formatDollars(fare)}`);
  });
  stay(poolId);
}

/** The booking fell through: unlock the pool (only if nobody has paid yet). */
export async function undoBooking(formData: FormData) {
  const user = await requireProfile();
  const poolId = String(formData.get("poolId") ?? "");
  const { pool } = await loadMemberPool(user, poolId);
  if (pool.bookerId !== user.id || pool.status !== "BOOKED") fail(poolId, "not_booker");
  if (approvedMembers(pool).some((m) => m.userId !== user.id && m.paidAt)) fail(poolId, "someone_paid");

  await prisma.$transaction(async (tx) => {
    await tx.pool.update({ where: { id: poolId }, data: { status: "OPEN", bookedAt: null, actualFareCents: null } });
    await tx.poolMember.updateMany({ where: { poolId }, data: { paidAt: null, paymentConfirmedAt: null } });
    await syncPool(tx, poolId); // sets OPEN/FULL and asks everyone to confirm again
    await postSystemMessage(tx, poolId, user.id, `${user.firstName} cancelled the booking. The pool is open again.`);
  });
  stay(poolId);
}

/** A rider says "I accepted the Split Fare" / "I paid the booker". */
export async function markPaid(formData: FormData) {
  const user = await requireProfile();
  const poolId = String(formData.get("poolId") ?? "");
  const { pool, me } = await loadMemberPool(user, poolId);
  if (!isBooked(pool)) fail(poolId, "not_booked");
  if (me.paidAt) return stay(poolId);

  await prisma.$transaction(async (tx) => {
    await tx.poolMember.update({ where: { id: me.id }, data: { paidAt: new Date() } });
    const what = pool.splitMethod === "UBER_SPLIT_FARE" ? "accepted the Split Fare" : "paid their share";
    await postSystemMessage(tx, poolId, user.id, `${user.firstName} says they ${what}`);
  });
  stay(poolId);
}

/** The booker confirms a rider's payment arrived. Undoes a "didn't pay" flag. */
export async function confirmPayment(formData: FormData) {
  const user = await requireProfile();
  const poolId = String(formData.get("poolId") ?? "");
  const memberId = String(formData.get("memberId") ?? "");
  const { pool } = await loadMemberPool(user, poolId);
  if (pool.bookerId !== user.id || !isBooked(pool)) fail(poolId, "not_booker");
  const member = approvedMembers(pool).find((m) => m.id === memberId && m.userId !== user.id);
  if (!member) fail(poolId, "not_member");

  await prisma.$transaction(async (tx) => {
    await tx.poolMember.update({
      where: { id: member.id },
      data: { paymentConfirmedAt: new Date(), paidAt: member.paidAt ?? new Date(), paymentFlaggedAt: null },
    });
    if (member.paymentFlaggedAt) await removeUnpaidPenalty(tx, member.userId, poolId);
  });
  stay(poolId);
}

/**
 * The booker says a rider never paid. Only after the ride's departure window
 * has started. Lowers the rider's reliability score, which other students
 * see when deciding whether to ride with them.
 */
export async function flagUnpaid(formData: FormData) {
  const user = await requireProfile();
  const poolId = String(formData.get("poolId") ?? "");
  const memberId = String(formData.get("memberId") ?? "");
  const { pool } = await loadMemberPool(user, poolId);
  if (pool.bookerId !== user.id || !isBooked(pool)) fail(poolId, "not_booker");
  if (pool.windowStart > new Date()) fail(poolId, "too_early");
  const member = approvedMembers(pool).find((m) => m.id === memberId && m.userId !== user.id);
  if (!member || member.paymentConfirmedAt) fail(poolId, "not_member");
  if (member.paymentFlaggedAt) return stay(poolId);
  // Optional: what happened, in the booker's words. Only moderators see it.
  const note = String(formData.get("note") ?? "").trim().slice(0, 500);

  await prisma.$transaction(async (tx) => {
    await tx.poolMember.update({ where: { id: member.id }, data: { paymentFlaggedAt: new Date() } });
    await recordReliability(tx, member.userId, poolId, "UNPAID_SHARE");
    await flagIfRepeated(tx, member.userId, "UNPAID_SHARE");
    await tx.report.create({
      data: {
        schoolId: user.schoolId, reporterId: user.id, targetUserId: member.userId, poolId, reason: "PAYMENT",
        details: note || "Marked \"didn't pay\" from the pool page.",
      },
    });
    await postSystemMessage(tx, poolId, user.id, `${user.firstName} reported that ${member.user.firstName} hasn't paid their share yet`);
  });
  stay(poolId);
}

/** Gives back the points taken by an "unpaid" flag (when the payment turns up). */
async function removeUnpaidPenalty(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  userId: string,
  poolId: string,
) {
  const events = await tx.reliabilityEvent.findMany({ where: { userId, poolId, type: "UNPAID_SHARE" }, select: { id: true } });
  await undoReliability(tx, events.map((e) => e.id));
}
