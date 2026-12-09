"use server";
// "Delete my account" (Profile → bottom of the page). Apple requires apps
// with accounts to offer this inside the app.
//
// What happens:
//   • upcoming trips are cancelled and the student leaves their pools (free),
//   • personal details are wiped: name, photo, bio, phone numbers, pay apps...,
//   • sign-ins, devices, alerts and notifications are deleted,
//   • the email is replaced, so the same address can sign up fresh later.
// Kept, without the personal details: past chat messages and ride records
// (other riders' history depends on them) and safety reports. A banned or
// suspended student's email is kept too, so deleting can't dodge a ban.
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { removeTripFromPools } from "@/lib/pools";

export type DeleteState = { error?: string } | undefined;

export async function deleteAccount(_prev: DeleteState, formData: FormData): Promise<DeleteState> {
  const user = await requireUser();
  if (String(formData.get("confirm") ?? "").trim().toUpperCase() !== "DELETE") {
    return { error: 'Type DELETE to confirm.' };
  }
  const keepEmail = user.status === "BANNED" || user.status === "SUSPENDED";

  await prisma.$transaction(
    async (tx) => {
      // 1. Upcoming trips: cancel, and leave any pool (no reliability penalty).
      const trips = await tx.trip.findMany({ where: { userId: user.id, status: { in: ["OPEN", "POOLED"] } }, select: { id: true } });
      for (const t of trips) {
        await tx.trip.update({ where: { id: t.id }, data: { status: "CANCELLED", cancelledAt: new Date() } });
        await removeTripFromPools(tx, t.id);
      }
      // 2. Things that only matter to this student.
      await tx.session.deleteMany({ where: { userId: user.id } });
      await tx.account.deleteMany({ where: { userId: user.id } });
      await tx.pushSubscription.deleteMany({ where: { userId: user.id } });
      await tx.appPushToken.deleteMany({ where: { userId: user.id } });
      await tx.locationShare.deleteMany({ where: { userId: user.id } });
      await tx.waitlistRequest.deleteMany({ where: { userId: user.id } });
      await tx.notification.deleteMany({ where: { userId: user.id } });
      await tx.block.deleteMany({ where: { blockerId: user.id } });
      await tx.driverProfile.deleteMany({ where: { userId: user.id } });
      await tx.invite.updateMany({ where: { createdById: user.id }, data: { isActive: false } });
      await tx.liveLook.deleteMany({ where: { userId: user.id } });
      // Free text that could say who they are or where they live, on every
      // trip and ride they were ever in (the ride records themselves stay).
      await tx.trip.updateMany({
        where: { userId: user.id },
        data: { placeAddress: null, notes: null, flightNumber: null, flightTime: null, campusSpotNote: null },
      });
      await tx.poolMember.updateMany({ where: { userId: user.id }, data: { requestNote: null, findMeNote: null, shareToken: null } });
      // Automatic chat lines name them ("Maya joined the pool"): take the name out.
      if (user.firstName) {
        const escaped = user.firstName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        await tx.$executeRaw`UPDATE "Message" SET "body" = regexp_replace("body", ${`\\m${escaped}\\M`}, 'Former student', 'g') WHERE "senderId" = ${user.id}`;
      }
      // 3. Wipe the personal details on the account itself.
      await tx.user.update({
        where: { id: user.id },
        data: {
          email: keepEmail ? user.email : `deleted-${user.id}@deleted.invalid`,
          name: null,
          firstName: "Former student",
          classYear: null,
          bio: null,
          image: null,
          gender: null,
          phone: null,
          emergencyContactName: null,
          emergencyContactPhone: null,
          payApps: [],
          emailNotifications: false,
          ...(keepEmail ? {} : { status: "DELETED" as const }),
        },
      });
    },
    { timeout: 20_000 },
  );

  // The session row is gone; clear the cookie too.
  const jar = await cookies();
  for (const name of ["authjs.session-token", "__Secure-authjs.session-token"]) jar.delete(name);
  redirect("/?deleted=1");
}
