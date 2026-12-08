"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Gender, PayApp } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { checkAdult } from "@/lib/age";
import { BIO_MAX, PAY_APP_OPTIONS, classYearOptions, isValidPhotoDataUrl } from "@/lib/profile-options";
import { syncPool } from "@/lib/pools";

export type ProfileState = { error?: string; saved?: boolean } | undefined;

// zod describes what valid form data looks like, and gives friendly errors.
const ProfileSchema = z.object({
  firstName: z.string().trim().min(1, "Please enter your first name.").max(40, "First name is too long."),
  classYear: z.string().refine((v) => classYearOptions().includes(v), "Please choose your class year."),
  bio: z.string().trim().max(BIO_MAX, `Bio must be ${BIO_MAX} characters or less.`),
  gender: z.enum(["", "WOMAN", "MAN", "NONBINARY"]),
  photo: z.string(), // "" means "keep the current photo"
  birthDate: z.string(),
  acceptTerms: z.string(),
});

export async function saveProfile(_prev: ProfileState, formData: FormData): Promise<ProfileState> {
  const user = await requireUser();

  const values = {
    firstName: String(formData.get("firstName") ?? ""),
    classYear: String(formData.get("classYear") ?? ""),
    bio: String(formData.get("bio") ?? ""),
    gender: String(formData.get("gender") ?? ""),
    photo: String(formData.get("photo") ?? ""),
    birthDate: String(formData.get("birthDate") ?? ""),
    acceptTerms: String(formData.get("acceptTerms") ?? ""),
  };
  const fail = (error: string): ProfileState => ({ error });

  const parsed = ProfileSchema.safeParse(values);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Please check the form.");
  const input = parsed.data;

  // Photo: optional, but it helps riders recognize each other at pickup.
  // "" keeps the current photo; "remove" deletes it.
  if (input.photo && input.photo !== "remove" && !isValidPhotoDataUrl(input.photo)) {
    return fail("That photo couldn't be used. Try a different JPEG or PNG.");
  }
  const image = input.photo === "remove" ? null : input.photo || user.image;

  // 18+ check: only needed once. The birth date is NOT saved.
  let ageVerifiedAt = user.ageVerifiedAt;
  if (!ageVerifiedAt) {
    const result = checkAdult(input.birthDate);
    if (!result.ok) {
      return fail(
        result.reason === "under18"
          ? "Sorry, you must be 18 or older to use OffCampus."
          : "Please enter a valid date of birth.",
      );
    }
    ageVerifiedAt = new Date();
  }

  // Terms: must be accepted once.
  let termsAcceptedAt = user.termsAcceptedAt;
  if (!termsAcceptedAt) {
    if (input.acceptTerms !== "on") return fail("Please accept the Terms and Community Guidelines.");
    termsAcceptedAt = new Date();
  }

  // Payment apps: only known values count.
  const allowedApps = PAY_APP_OPTIONS.map((o) => o.value as string);
  const payApps = [...new Set(formData.getAll("payApps").map(String))].filter((a) => allowedApps.includes(a)) as PayApp[];
  const canUberSplit = payApps.includes("UBER");

  const isFirstTime = !user.profileCompletedAt;
  const gender = (input.gender || null) as Gender | null;

  await prisma.user.update({
    where: { id: user.id },
    data: {
      firstName: input.firstName,
      classYear: input.classYear,
      bio: input.bio || null,
      gender,
      payApps,
      image,
      ageVerifiedAt,
      termsAcceptedAt,
      profileCompletedAt: user.profileCompletedAt ?? new Date(),
    },
  });

  // Upcoming trips keep a copy of "will accept Uber Split Fare" for matching.
  if (canUberSplit !== user.payApps.includes("UBER")) {
    await prisma.trip.updateMany({
      where: { userId: user.id, status: { in: ["OPEN", "POOLED"] } },
      data: { canUberSplit, ...(canUberSplit ? {} : { appSplitOnly: false }) },
    });
  }

  // Upcoming trips keep a copy of the payment apps too (matching checks that
  // riders can pay each other). Then the rider's open pools are re-checked, so
  // the booker and the way to split update by themselves.
  const appsChanged = [...payApps].sort().join() !== [...user.payApps].sort().join();
  if (appsChanged) {
    await prisma.trip.updateMany({
      where: { userId: user.id, status: { in: ["OPEN", "POOLED"] } },
      data: { payApps },
    });
  }

  // Upcoming trips keep a private copy of gender for women-only matching.
  // Not a woman (any more)? Their trips stop being women-only.
  if (gender !== user.gender) {
    await prisma.trip.updateMany({
      where: { userId: user.id, status: { in: ["OPEN", "POOLED"] } },
      data: { riderGender: gender, ...(gender === "WOMAN" ? {} : { sameGenderOnly: false }) },
    });
  }

  if (appsChanged || gender !== user.gender) {
    const pools = await prisma.pool.findMany({
      where: { status: { in: ["OPEN", "FULL"] }, members: { some: { userId: user.id, status: "APPROVED" } } },
      select: { id: true },
    });
    for (const pool of pools) await syncPool(prisma, pool.id);
  }

  revalidatePath("/", "layout"); // refresh the header avatar everywhere

  // New users go straight to the app; returning users stay on the page.
  if (isFirstTime) redirect("/board?welcome=1");
  return { saved: true };
}
