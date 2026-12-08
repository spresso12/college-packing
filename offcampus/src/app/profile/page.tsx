import { requireUser } from "@/lib/session";
import { formatPhone } from "@/lib/payments";
import { signOut } from "@/auth";
import { classYearOptions } from "@/lib/profile-options";
import { ProfileForm } from "./ProfileForm";
import { DeleteAccount } from "./DeleteAccount";
import { prisma } from "@/lib/db";
import { reliabilityLabel } from "@/lib/reliability";
import { unblockUser } from "@/app/safety/actions";
import type { ReliabilityEventType } from "@prisma/client";
import Link from "next/link";
import { pushEnabled } from "@/lib/push";
import { PushToggle } from "@/app/notifications/PushToggle";
import { sendTestNotification, setEmailNotifications } from "@/app/notifications/actions";
import { UserPlus } from "lucide-react";
import { Ico } from "@/components/icons";

const EVENT_LABELS: Record<ReliabilityEventType, string> = {
  COMPLETED_RIDE: "finished a ride",
  ON_TIME_CANCEL: "cancelled in time (free)",
  LATE_CANCEL: "late cancel",
  NO_SHOW: "reported as a no-show",
  UNPAID_SHARE: "share reported unpaid",
};

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ welcome?: string; unblocked?: string }>;
}) {
  const user = await requireUser();
  const { welcome, unblocked } = await searchParams;
  const isOnboarding = !user.profileCompletedAt || welcome === "1";
  const [events, blocks] = await Promise.all([
    prisma.reliabilityEvent.findMany({
      where: { userId: user.id },
      include: { pool: { select: { placeName: true } } },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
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
          classYears={classYearOptions()}
          initial={{
            firstName: user.firstName ?? "",
            classYear: user.classYear ?? "",
            bio: user.bio ?? "",
            gender: user.gender ?? "",
            image: user.image,
            emergencyName: user.emergencyContactName ?? "",
            emergencyPhone: user.emergencyContactPhone ? formatPhone(user.emergencyContactPhone) : "",
            payApps: user.payApps,
          }}
          needsAgeCheck={!user.ageVerifiedAt}
          needsTerms={!user.termsAcceptedAt}
        />
      </div>

      {!isOnboarding && (
        <div className="card text-sm text-stone-600">
          <p>
            Reliability score: <strong>{user.reliabilityScore}</strong>/100 · {reliabilityLabel(user.reliabilityScore)}
          </p>
          <p className="hint">
            Cancelling under 3 hours before a ride (−10), not showing up (−20) or not paying your share (−15) lower it. Each
            finished ride adds +2. Other students see it.
          </p>
          {events.length > 0 && (
            <ul className="mt-2 space-y-0.5 text-xs">
              {events.map((e) => (
                <li key={e.id}>
                  {e.delta > 0 ? `+${e.delta}` : e.delta} · {EVENT_LABELS[e.type]}
                  {e.pool && ` (${e.pool.placeName})`}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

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
              <p className="text-xs text-stone-500">
                {user.emailNotifications ? `On: sent to ${user.email}` : "Off. You'll still get sign-in emails."}
              </p>
            </div>
            <input type="hidden" name="on" value={user.emailNotifications ? "false" : "true"} />
            <button type="submit" className={`${user.emailNotifications ? "btn-secondary" : "btn-primary"} shrink-0 px-3 py-2 text-sm`}>
              Turn {user.emailNotifications ? "off" : "on"}
            </button>
          </form>
          {pushEnabled() && <PushToggle publicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!} />}
          <form action={sendTestNotification}>
            <button type="submit" className="text-xs text-brand-600 underline">Send me a test notification</button>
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
                <button type="submit" className="btn-secondary px-3 py-1 text-xs">Unblock</button>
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
