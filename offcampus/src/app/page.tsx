import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { prisma } from "@/lib/db";
import { ArrowRight, GraduationCap, Handshake, Plane, Smile, Sprout } from "lucide-react";

// Landing page for signed-out visitors. Signed-in users skip straight to the ride board.
export default async function LandingPage({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  if (await getCurrentUser()) redirect("/board");
  const { deleted } = await searchParams;
  // "Now at Stanford": comes from the schools in the database, so adding a
  // school (prisma/schools.ts) updates this line too.
  const schools = await prisma.school.findMany({ where: { isActive: true }, select: { shortName: true }, orderBy: { createdAt: "asc" } });
  const where = schools.map((s) => s.shortName).join(" · ") || "your campus";

  return (
    <div className="space-y-8 pt-6">
      {deleted === "1" && (
        <p className="rounded-xl bg-white p-3 text-center text-sm text-stone-700 shadow-sm">Your account was deleted. Thanks for riding with us.</p>
      )}
      {/* Hero: a cardinal panel with a soft pattern of "routes" behind the words. */}
      <section className="relative overflow-hidden rounded-3xl bg-brand-600 px-6 pt-8 pb-7 text-white shadow-lg">
        <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.12]" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice">
          <path d="M-20 240 C 80 200, 120 120, 220 130 S 360 60, 430 20" fill="none" stroke="white" strokeWidth="2" strokeDasharray="6 8" />
          <path d="M-20 290 C 100 260, 180 220, 260 230 S 380 180, 430 150" fill="none" stroke="white" strokeWidth="2" strokeDasharray="6 8" />
          <circle cx="220" cy="130" r="6" fill="white" />
          <circle cx="260" cy="230" r="6" fill="white" />
        </svg>
        <div className="relative space-y-4">
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-semibold tracking-[0.18em] text-white/75 uppercase">Now at {where}</p>
            {/* Small tag in the corner: one shared car instead of several. */}
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800">
              <Sprout aria-hidden strokeWidth={2} className="size-3.5" />
              Eco friendly
              <Smile aria-hidden strokeWidth={2} className="size-3.5" />
            </span>
          </div>
          <h1 className="text-[2.6rem] leading-[1.05] font-semibold">
            Split the ride.
            <br />
            <em className="font-normal text-sandstone-light">Make a connection.</em>
          </h1>
          <p className="text-base text-white/85">
            Post your trip and get matched with verified students leaving at the same time so you can share an Uber
            or Lyft.
          </p>
          <Link
            href="/signin"
            // The school's own colors only (white on the school color), made to stand
            // out with a glow, a shadow and an arrow so it clearly reads as "tap here".
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-4 text-lg font-bold text-brand-700 shadow-lg shadow-black/30 ring-4 ring-white/30 transition hover:bg-stone-50 hover:ring-white/50 active:scale-[0.98]"
          >
            Get started with your school email
            <ArrowRight aria-hidden strokeWidth={2.25} className="size-5" />
          </Link>
        </div>
      </section>

      <section className="space-y-3">
        <p className="eyebrow">How it works</p>
        <ol className="space-y-3">
          {[
            ["Post your trip", "Where you're going and when you can leave."],
            ["Get matched", "We find students leaving at the same time. You approve who rides with you."],
            ["Meet, then book", "Meet at a roadside spot on campus. Then one of you books the car, and the fare is split."],
          ].map(([title, body], i) => (
            <li key={title} className="card flex gap-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 font-serif text-lg font-semibold text-brand-700">
                {i + 1}
              </span>
              <div>
                <h2 className="font-semibold">{title}</h2>
                <p className="text-sm text-stone-600">{body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* Three quick facts. Plain text (no boxes), so they don't look like buttons. */}
      <section className="grid grid-cols-3 divide-x divide-stone-200 border-t border-stone-200 pt-4 text-center">
        {(
          [
            [Plane, "Airport runs + more", "split the fare"],
            [GraduationCap, "Students only", "verified school email"],
            [Handshake, "You decide", "approve who joins"],
          ] as const
        ).map(([Icon, title, body]) => (
          <div key={title} className="px-2">
            <Icon aria-hidden strokeWidth={1.5} className="mx-auto size-5 text-stone-500" />
            <p className="mt-1 text-sm font-semibold">{title}</p>
            <p className="text-sm text-stone-600">{body}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
