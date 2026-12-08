import { requireUser } from "@/lib/session";
import { signOut } from "@/auth";
import { ProfileForm } from "./ProfileForm";
import { DeleteAccount } from "./DeleteAccount";
import Link from "next/link";
import { UserPlus } from "lucide-react";
import { Ico } from "@/components/icons";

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
        <p className="mt-1 text-stone-600">
          {isOnboarding
            ? "Finish your profile to see and post rides."
            : `Signed in as ${user.email}`}
        </p>
      </div>

      <div className="card">
        <ProfileForm
          initial={{
            firstName: user.firstName ?? "",
            gender: user.gender ?? "",
            image: user.image,
            payApps: user.payApps,
          }}
          needsAgeCheck={!user.ageVerifiedAt}
          needsTerms={!user.termsAcceptedAt}
        />
      </div>

      {!isOnboarding && (
        // Notifications are always on (no buttons): nobody can miss a match by
        // having them off. In the iPhone app, the phone's own Settings can mute them.
        <section id="notifications" className="card scroll-mt-20 space-y-2 text-sm">
          <h2 className="font-semibold">Notifications</h2>
          <p className="text-stone-700">We email you, and notify you in the iPhone app, when:</p>
          <ul className="list-disc space-y-0.5 pl-5 text-stone-700">
            <li>you have a match</li>
            <li>someone asks to join your ride</li>
            <li>your ride changes (new time, meeting spot, or someone can&apos;t go)</li>
            <li>someone sends you a message</li>
            <li>your ride leaves in 2 hours</li>
          </ul>
          <p className="text-stone-600">
            All of them are also on the <Link href="/notifications" className="text-brand-600 underline">notifications page</Link>.
          </p>
        </section>
      )}

      {!isOnboarding && (
        <Link href="/invite" className="card flex items-center justify-between text-sm">
          <span className="font-semibold"><Ico as={UserPlus} className="mr-1" />Invite friends</span>
          <span aria-hidden>→</span>
        </Link>
      )}


      <form
        action={async () => {
          "use server";
          await signOut({ redirectTo: "/" });
        }}
      >
        <button type="submit" className="btn-secondary w-full">Sign out</button>
      </form>

      <DeleteAccount />
    </div>
  );
}
