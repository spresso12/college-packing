// Helpers to get the signed-in user inside pages and server actions.
//
// Typical use at the top of a page:
//     const user = await requireProfile();   // redirects if not allowed
import { cache } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";

/**
 * The signed-in user (with their school), or null.
 * `cache` means multiple calls during one page load only hit the database once.
 */
export const getCurrentUser = cache(async () => {
  const session = await auth();
  const email = session?.user?.email;
  if (!email) return null;
  return prisma.user.findUnique({
    where: { email: email.toLowerCase() },
    include: { school: true },
  });
});

export type CurrentUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

/** Requires sign-in. Sends visitors to /signin. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  if (user.status === "BANNED" || user.status === "SUSPENDED") redirect("/signin?error=suspended");
  return user;
}

/** A profile is complete once the onboarding form has been filled in. */
export function isProfileComplete(user: CurrentUser): boolean {
  return Boolean(
    // (Class year used to be asked too; it was removed.)
    user.firstName && user.ageVerifiedAt && user.termsAcceptedAt,
  );
}

/**
 * Requires sign-in AND a complete profile (name, class year, 18+ check, terms; the photo is optional).
 * Only users who pass this can see or post trips.
 */
export async function requireProfile(): Promise<CurrentUser> {
  const user = await requireUser();
  if (!isProfileComplete(user)) redirect("/profile?welcome=1");
  return user;
}

function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

/** Admins: role ADMIN in the database, or listed in the ADMIN_EMAILS env var. */
export function isAdmin(user: CurrentUser): boolean {
  return user.role === "ADMIN" || adminEmails().includes(user.email.toLowerCase());
}

export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireProfile();
  if (!isAdmin(user)) redirect("/board");
  return user;
}
