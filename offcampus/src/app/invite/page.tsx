import { prisma } from "@/lib/db";
import { requireProfile } from "@/lib/session";
import { personalInvite, qrSvg } from "@/lib/invites";
import { absoluteUrl } from "@/lib/site";
import { ShareButtons } from "./ShareButtons";

export const metadata = { title: "Invite friends · OffCampus" };

// Your personal invite link + QR code, for group chats, dorm boards and clubs.
export default async function InvitePage() {
  const user = await requireProfile();
  const invite = await personalInvite(user);
  const url = absoluteUrl(`/join/${invite.code}`);
  const [svg, joined] = await Promise.all([qrSvg(url), prisma.user.count({ where: { invitedById: invite.id } })]);
  const text = `I'm using OffCampus to split rides to the airport with other ${user.school.shortName} students. Join with your school email:`;

  return (
    <div className="space-y-5 pt-4">
      <div>
        <h1 className="text-2xl font-bold">Invite friends</h1>
        <p className="text-sm text-stone-600">Only people with a @{user.school.emailDomain} email can join.</p>
      </div>

      <div className="card space-y-4 text-center">
        {/* The QR code is generated on our server from your link: safe to show as-is. */}
        <div className="mx-auto w-48" aria-label="QR code for your invite link" dangerouslySetInnerHTML={{ __html: svg }} />
        <p className="break-all rounded-xl bg-stone-50 p-2 font-mono text-xs">{url}</p>
        <ShareButtons url={url} text={text} />
        <p className="text-xs text-stone-500">
          {joined === 0 ? "Nobody has joined with your link yet." : `${joined} student${joined === 1 ? "" : "s"} joined with your link 🙌`}
        </p>
      </div>

      <p className="hint">
        People who open your link see how many rides are being shared, never who is going.
      </p>
    </div>
  );
}
