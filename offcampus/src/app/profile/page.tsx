import { requireUser } from "@/lib/session";
import { signOut } from "@/auth";
import { classYearOptions } from "@/lib/profile-options";
import { ProfileForm } from "./ProfileForm";

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ welcome?: string }>;
}) {
  const user = await requireUser();
  const { welcome } = await searchParams;
  const isOnboarding = !user.profileCompletedAt || welcome === "1";

  return (
    <div className="space-y-6 pt-4">
      <div>
        <h1 className="text-2xl font-bold">{isOnboarding ? "Set up your profile" : "Your profile"}</h1>
        <p className="mt-1 text-slate-600">
          {isOnboarding
            ? `You're verified as a ${user.school.shortName} student. Finish your profile to see and post rides.`
            : `Signed in as ${user.email}`}
        </p>
      </div>

      <div className="card">
        <ProfileForm
          classYears={classYearOptions()}
          initial={{
            firstName: user.firstName ?? "",
            classYear: user.classYear ?? "",
            bio: user.bio ?? "",
            gender: user.gender ?? "",
            image: user.image,
          }}
          needsAgeCheck={!user.ageVerifiedAt}
          needsTerms={!user.termsAcceptedAt}
        />
      </div>

      {!isOnboarding && (
        <div className="card text-sm text-slate-600">
          <p>
            Reliability score: <strong>{user.reliabilityScore}</strong>/100
          </p>
          <p className="hint">Goes down with late cancellations and no-shows. Other students can see it.</p>
        </div>
      )}

      <form
        action={async () => {
          "use server";
          await signOut({ redirectTo: "/" });
        }}
      >
        <button type="submit" className="btn-secondary w-full">Sign out</button>
      </form>
    </div>
  );
}
