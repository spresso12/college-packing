import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireProfile } from "@/lib/session";
import { ReportForm } from "./ReportForm";
import { Siren } from "lucide-react";
import { Ico } from "@/components/icons";

export const metadata = { title: "Report · OffCampus" };

// /report?user=<id>&pool=<id>   or   /report?message=<id>
export default async function ReportPage({
  searchParams,
}: {
  searchParams: Promise<{ user?: string; pool?: string; message?: string }>;
}) {
  const me = await requireProfile();
  const { user: userId, pool: poolId, message: messageId } = await searchParams;

  const message = messageId
    ? await prisma.message.findFirst({
        where: { id: messageId, kind: "USER", pool: { schoolId: me.schoolId } },
        select: { id: true, body: true, poolId: true, sender: { select: { id: true, firstName: true } } },
      })
    : null;
  const target = message?.sender ?? (userId
    ? await prisma.user.findFirst({ where: { id: userId, schoolId: me.schoolId }, select: { id: true, firstName: true } })
    : null);
  if (!target || target.id === me.id) notFound();

  return (
    <div className="space-y-4 pt-4">
      <div>
        <Link href={poolId || message ? `/pools/${poolId ?? message!.poolId}` : "/board"} className="text-sm text-brand-600">← Back</Link>
        <h1 className="mt-1 text-2xl font-bold">Report {target.firstName}</h1>
        <p className="text-sm text-stone-600">
          {target.firstName} won&apos;t be told who reported them.
        </p>
      </div>

      <div className="rounded-2xl bg-red-50 p-3 text-sm text-red-800">
        <Ico as={Siren} className="mr-1" /><strong>In danger right now?</strong> Call <a href="tel:911" className="font-semibold underline">911</a> first, then
        report it here.
      </div>

      {message && (
        <blockquote className="card border-l-4 border-l-stone-400 text-sm text-stone-700">&ldquo;{message.body}&rdquo;</blockquote>
      )}

      <div className="card">
        <ReportForm userId={target.id} userName={target.firstName ?? "them"} poolId={poolId ?? message?.poolId ?? ""} messageId={message?.id ?? ""} />
      </div>
    </div>
  );
}
