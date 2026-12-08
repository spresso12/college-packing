"use server";
// Booking and paying: confirm your share, choose how to split, "I booked it",
// "I paid", and the booker's "got it" / "didn't pay".
//
// OffCampus never handles money. These actions only record what riders say,
// so that everyone can see who has paid, and a rider who never pays gets a
// lower reliability score that future matches can see.
import { redirect } from "next/navigation";
import type { SplitMethod } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireProfile, type CurrentUser } from "@/lib/session";
import { approvedMembers, poolInclude, syncPool } from "@/lib/pools";
import { postSystemMessage } from "@/lib/chat";
import { normalizeCashtag, normalizePhone, normalizeVenmo, normalizeZelle, parseDollars } from "@/lib/payments";
import { formatDollars } from "@/lib/trips";
import { flagIfRepeated, recordReliability, undoReliability } from "@/lib/reliability";
import { forMembers, queueNotifications } from "@/lib/notify";


function fail(poolId: string, code: string): never {
  redirect(`/pools/${poolId}?error=${code}#money`);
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
 * "I'm in for my share." Before booking, every rider confirms. When the
 * booker will use Uber's Split Fare, riders also share their phone number
 * with the booker (this pool only) so the booker can add them in Uber.
 */
export async function confirmShare(formData: FormData) {
  const user = await requireProfile();
  const poolId = String(formData.get("poolId") ?? "");
  const { pool, me } = await loadMemberPool(user, poolId);
  if (pool.status === "BOOKED" || pool.status === "COMPLETED") fail(poolId, "already_booked");

  const isBooker = pool.bookerId === user.id;
  // Split Fare only works for riders who have Uber and will accept the invite.
  if (pool.splitMethod === "UBER_SPLIT_FARE" && !user.payApps.includes("UBER")) fail(poolId, "no_uber_me");
  let phone: string | null = null;
  if (pool.splitMethod === "UBER_SPLIT_FARE" && !isBooker) {
    phone = normalizePhone(String(formData.get("phone") ?? ""));
    if (!phone) fail(poolId, "phone");
    if (formData.get("sharePhone") !== "on") fail(poolId, "share_phone");
  }

  await prisma.$transaction(async (tx) => {
    if (phone) await tx.user.update({ where: { id: user.id }, data: { phone } });
    await tx.poolMember.update({
      where: { id: me.id },
      data: { shareConfirmedAt: new Date(), ...(phone ? { sharePhone: true } : {}) },
    });
  });
  redirect(`/pools/${poolId}#money`);
}

/** The booker picks Uber Split Fare or "pay me back", plus their payment handles. */
export async function setSplitMethod(formData: FormData) {
  const user = await requireProfile();
  const poolId = String(formData.get("poolId") ?? "");
  const { pool } = await loadMemberPool(user, poolId);
  if (pool.bookerId !== user.id) fail(poolId, "not_booker");
  if (pool.status === "BOOKED" || pool.status === "COMPLETED") fail(poolId, "already_booked");

  const method: SplitMethod = formData.get("method") === "PAY_BOOKER" ? "PAY_BOOKER" : "UBER_SPLIT_FARE";
  // A rider joined on the promise that everyone splits in Uber.
  if (method === "PAY_BOOKER" && pool.appSplitOnly) fail(poolId, "app_split_only");
  // Split Fare needs everyone (booker included) to have Uber.
  if (method === "UBER_SPLIT_FARE" && approvedMembers(pool).some((m) => !m.user.payApps.includes("UBER"))) fail(poolId, "no_uber");
  const handles = { payVenmo: null as string | null, payCashtag: null as string | null, payZelle: null as string | null };
  if (method === "PAY_BOOKER") {
    const venmo = String(formData.get("venmo") ?? "").trim();
    const cashtag = String(formData.get("cashtag") ?? "").trim();
    const zelle = String(formData.get("zelle") ?? "").trim();
    handles.payVenmo = venmo ? normalizeVenmo(venmo) : null;
    handles.payCashtag = cashtag ? normalizeCashtag(cashtag) : null;
    handles.payZelle = zelle ? normalizeZelle(zelle) : null;
    if ((venmo && !handles.payVenmo) || (cashtag && !handles.payCashtag) || (zelle && !handles.payZelle)) fail(poolId, "handle");
    if (!handles.payVenmo && !handles.payCashtag && !handles.payZelle) fail(poolId, "no_handle");
  }

  const changed = method !== pool.splitMethod;
  await prisma.$transaction(async (tx) => {
    await tx.pool.update({ where: { id: poolId }, data: { splitMethod: method, ...handles } });
    if (changed) {
      // Riders agreed to a different way of paying, so they confirm again.
      await tx.poolMember.updateMany({ where: { poolId, status: "APPROVED" }, data: { shareConfirmedAt: null } });
      const how = method === "UBER_SPLIT_FARE" ? "Uber Split Fare" : `paying ${user.firstName} back`;
      await postSystemMessage(tx, poolId, user.id, `${user.firstName} changed how we split the fare: ${how}. Please confirm your share again.`);
    }
  });
  redirect(`/pools/${poolId}#money`);
}

/** The organizer hands booking to another rider (before it's booked). */
export async function setBooker(formData: FormData) {
  const user = await requireProfile();
  const poolId = String(formData.get("poolId") ?? "");
  const bookerId = String(formData.get("bookerId") ?? "");
  const { pool } = await loadMemberPool(user, poolId);
  if (pool.creatorId !== user.id) fail(poolId, "not_organizer");
  if (pool.status === "BOOKED" || pool.status === "COMPLETED") fail(poolId, "already_booked");
  const newBooker = approvedMembers(pool).find((m) => m.userId === bookerId);
  if (!newBooker) fail(poolId, "not_member");
  if (bookerId === pool.bookerId) redirect(`/pools/${poolId}#money`);

  await prisma.$transaction(async (tx) => {
    // The old booker's payment handles don't belong to the new booker.
    await tx.pool.update({
      where: { id: poolId },
      data: { bookerId, splitMethod: "UBER_SPLIT_FARE", payVenmo: null, payCashtag: null, payZelle: null },
    });
    await tx.poolMember.updateMany({ where: { poolId, status: "APPROVED" }, data: { shareConfirmedAt: null } });
    await postSystemMessage(tx, poolId, user.id, `${newBooker.user.firstName} will book the ride. Please confirm your share again.`);
  });
  redirect(`/pools/${poolId}#money`);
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
  if (members.some((m) => !m.shareConfirmedAt)) fail(poolId, "not_confirmed");

  // The real fare: needed to work out exact "pay me back" amounts.
  const fareInput = String(formData.get("fare") ?? "").trim();
  const fare = fareInput ? parseDollars(fareInput) : null;
  if (fareInput && fare === null) fail(poolId, "fare");
  if (pool.splitMethod === "PAY_BOOKER" && fare === null) fail(poolId, "fare_needed");

  await prisma.$transaction(async (tx) => {
    await tx.pool.update({ where: { id: poolId }, data: { status: "BOOKED", bookedAt: new Date(), actualFareCents: fare } });
    // The booker paid the fare, so their own share is settled.
    await tx.poolMember.updateMany({ where: { poolId, userId: user.id }, data: { paidAt: new Date(), paymentConfirmedAt: new Date() } });
    const total = fare !== null ? ` (${formatDollars(fare)} total)` : "";
    const next =
      pool.splitMethod === "UBER_SPLIT_FARE"
        ? "Watch for the Split Fare invite in your Uber app and accept it before the ride ends."
        : "Pay your share using the buttons on this page.";
    await postSystemMessage(tx, poolId, user.id, `${user.firstName} booked the ride${total}. ${next}`);
  });
  queueNotifications(
    forMembers(members.map((m) => m.userId), user.id, {
      type: "POOL_UPDATED",
      title: `Your ride to ${pool.placeName} is booked`,
      body: `${user.firstName} booked it. ${pool.splitMethod === "UBER_SPLIT_FARE" ? "Accept the Split Fare invite in your Uber app." : "Open the pool to pay your share."}`,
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
  redirect(`/pools/${poolId}#money`);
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
  redirect(`/pools/${poolId}#money`);
}

/** A rider says "I accepted the Split Fare" / "I paid the booker". */
export async function markPaid(formData: FormData) {
  const user = await requireProfile();
  const poolId = String(formData.get("poolId") ?? "");
  const { pool, me } = await loadMemberPool(user, poolId);
  if (!isBooked(pool)) fail(poolId, "not_booked");
  if (me.paidAt) redirect(`/pools/${poolId}#money`);

  await prisma.$transaction(async (tx) => {
    await tx.poolMember.update({ where: { id: me.id }, data: { paidAt: new Date() } });
    const what = pool.splitMethod === "UBER_SPLIT_FARE" ? "accepted the Split Fare" : "paid their share";
    await postSystemMessage(tx, poolId, user.id, `${user.firstName} says they ${what}`);
  });
  redirect(`/pools/${poolId}#money`);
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
  redirect(`/pools/${poolId}#money`);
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
  if (member.paymentFlaggedAt) redirect(`/pools/${poolId}#money`);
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
  redirect(`/pools/${poolId}#money`);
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
