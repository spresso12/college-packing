import { requireUser } from "@/lib/session";
import { signOut } from "@/auth";
import { ProfileForm } from "./ProfileForm";
import { DeleteAccount } from "./DeleteAccount";
import { prisma } from "@/lib/db";
import { unblockUser } from "@/app/safety/actions";
import Link from "next/link";
import { pushEnabled } from "@/lib/push";
import { apnsEnabled } from "@/lib/apns";
import { PushToggle } from "@/app/notifications/PushToggle";
import { sendTestNotification, setEmailNotifications } from "@/app/notifications/actions";
import { UserPlus } from "lucide-react";
import { Ico } from "@/components/icons";

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ welcome?: string; unblocked?: string }>;
}) {
  const user = await requireUser();
  const { welcome, unblocked } = await searchParams;
  const isOnboarding = !user.profileCompletedAt || welcome === "1";
  const [blocks] = await Promise.all([
    prisma.block.findMany({
      where: { blockerId: user.id },
      include: { blocked: { select: { id: true, firstName: true } } },
      orderBy: { createdAt: "desc" },
    }),
  ]);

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
        <section id="notifications" className="card scroll-mt-20 space-y-3 text-sm">
          <h2 className="font-semibold">Notifications</h2>
          <p className="text-stone-600">
            Matches, join requests, pool changes, and a reminder 2 hours before a ride. Always on the{" "}
            <Link href="/notifications" className="text-brand-600 underline">notifications page</Link>.
          </p>
          <form action={setEmailNotifications} className="flex items-center justify-between gap-3">
            <div>
              <p className="font-medium">Email</p>
              <p className="text-sm text-stone-600">
                {user.emailNotifications ? `On: sent to ${user.email}` : "Off. You'll still get sign-in emails."}
              </p>
            </div>
            <input type="hidden" name="on" value={user.emailNotifications ? "false" : "true"} />
            <button type="submit" className={`${user.emailNotifications ? "btn-secondary" : "btn-primary"} shrink-0 px-3 py-2 text-sm`}>
              Turn {user.emailNotifications ? "off" : "on"}
            </button>
          </form>
          {/* Shown in the iPhone app too, where it explains if notifications aren't ready yet. */}
          <PushToggle publicKey={pushEnabled() ? process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY! : ""} appReady={apnsEnabled()} />
          <form action={sendTestNotification}>
            <button type="submit" className="text-sm text-brand-600 underline">Send me a test notification</button>
          </form>
        </section>
      )}

      {!isOnboarding && (
        <Link href="/invite" className="card flex items-center justify-between text-sm">
          <span className="font-semibold"><Ico as={UserPlus} className="mr-1" />Invite friends</span>
          <span aria-hidden>→</span>
        </Link>
      )}

      {!isOnboarding && (
        <section id="blocked" className="card space-y-2 text-sm">
          <h2 className="font-semibold">Blocked students</h2>
          {unblocked && <p className="text-emerald-700">Unblocked.</p>}
          {blocks.length === 0 ? (
            <p className="text-stone-600">You haven&apos;t blocked anyone.</p>
          ) : (
            blocks.map((b) => (
              <form key={b.id} action={unblockUser} className="flex items-center justify-between">
                <input type="hidden" name="userId" value={b.blocked.id} />
                <span>{b.blocked.firstName}</span>
                <button type="submit" className="btn-secondary px-3 py-1 text-sm">Unblock</button>
              </form>
            ))
          )}
        </section>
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
