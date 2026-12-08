import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { qrSvg } from "@/lib/invites";
import { absoluteUrl } from "@/lib/site";
import { createInvite, setInviteActive } from "./actions";

// Invite links with QR codes for dorms, clubs and events, plus how well each works.
export default async function AdminInvitesPage() {
  const admin = await requireAdmin();
  const [invites, opens, personal] = await Promise.all([
    prisma.invite.findMany({
      where: { schoolId: admin.schoolId, label: { not: null } },
      include: { _count: { select: { signups: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.analyticsEvent.findMany({
      where: { schoolId: admin.schoolId, name: "invite_opened" },
      select: { props: true },
      take: 10_000,
    }),
    // Students' personal links, all together.
    prisma.user.count({ where: { schoolId: admin.schoolId, invitedBy: { label: null } } }),
  ]);
  const openCount = new Map<string, number>();
  for (const e of opens) {
    const id = (e.props as { inviteId?: string } | null)?.inviteId;
    if (id) openCount.set(id, (openCount.get(id) ?? 0) + 1);
  }
  const withQr = await Promise.all(invites.map(async (i) => ({ ...i, url: absoluteUrl(`/join/${i.code}`), svg: await qrSvg(absoluteUrl(`/join/${i.code}`)) })));

  return (
    <div className="space-y-5 pt-4">
      <div>
        <Link href="/admin" className="text-sm text-brand-600">← Admin</Link>
        <h1 className="mt-1 text-2xl font-bold">Invite links</h1>
        <p className="text-sm text-stone-600">
          One per dorm, club or event. Students&apos; personal links: {personal} sign-up{personal === 1 ? "" : "s"} so far.
        </p>
      </div>

      <form action={createInvite} className="card flex gap-2">
        <input name="label" required maxLength={60} placeholder="e.g. Branner Hall group chat" className="input flex-1 py-2" aria-label="Label" />
        <button type="submit" className="btn-primary shrink-0 px-3 py-2">Create</button>
      </form>

      {withQr.map((i) => (
        <section key={i.id} className={`card space-y-3 text-sm ${i.isActive ? "" : "opacity-60"}`}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-semibold">{i.label}</h2>
              <p className="text-sm text-stone-600">
                {openCount.get(i.id) ?? 0} opened · {i._count.signups} signed up{!i.isActive && " · turned off"}
              </p>
            </div>
            <form action={setInviteActive}>
              <input type="hidden" name="inviteId" value={i.id} />
              <input type="hidden" name="active" value={i.isActive ? "false" : "true"} />
              <button type="submit" className="btn-secondary px-2 py-1 text-sm">{i.isActive ? "Turn off" : "Turn on"}</button>
            </form>
          </div>
          <div className="flex items-center gap-3">
            <div className="w-24 shrink-0" dangerouslySetInnerHTML={{ __html: i.svg }} />
            <div className="min-w-0 space-y-2">
              <p className="break-all font-mono text-sm">{i.url}</p>
              <a href={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(i.svg)}`} download={`offcampus-${i.code}.svg`} className="text-sm text-brand-600 underline">
                Download QR code
              </a>
            </div>
          </div>
        </section>
      ))}
    </div>
  );
}
