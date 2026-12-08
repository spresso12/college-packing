"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Gender } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { checkAdult } from "@/lib/age";
import { BIO_MAX, classYearOptions, isValidPhotoDataUrl } from "@/lib/profile-options";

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

  // Photo: required (helps everyone know who they're riding with).
  if (input.photo && !isValidPhotoDataUrl(input.photo)) {
    return fail("That photo couldn't be used. Try a different JPEG or PNG.");
  }
  const image = input.photo || user.image;
  if (!image) return fail("Please add a profile photo.");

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

  const isFirstTime = !user.profileCompletedAt;

  await prisma.user.update({
    where: { id: user.id },
    data: {
      firstName: input.firstName,
      classYear: input.classYear,
      bio: input.bio || null,
      gender: (input.gender || null) as Gender | null,
      image,
      ageVerifiedAt,
      termsAcceptedAt,
      profileCompletedAt: user.profileCompletedAt ?? new Date(),
    },
  });

  revalidatePath("/", "layout"); // refresh the header avatar everywhere

  // New users go straight to the app; returning users stay on the page.
  if (isFirstTime) redirect("/board");
  return { saved: true };
}
