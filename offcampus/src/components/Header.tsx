import Link from "next/link";
import { getCurrentUser, isAdmin, isProfileComplete } from "@/lib/session";
import { unreadCount } from "@/lib/notify";
import { Bell, User } from "lucide-react";
import { absoluteUrl } from "@/lib/site";
import { ShareSiteButton } from "./ShareSiteButton";

export async function Header() {
  const user = await getCurrentUser();
  const unread = user && isProfileComplete(user) ? await unreadCount(user.id) : 0;

  return (
    // A solid band in the school's color, like a college letterhead.
    // pt-[env(...)] keeps it clear of the iPhone notch when installed as an app.
    <header className="sticky top-0 z-10 bg-brand-600 pt-[env(safe-area-inset-top)] text-white shadow-[0_1px_0_rgb(0_0_0/0.15)]">
      <div className="mx-auto flex h-14 max-w-md items-center justify-between gap-2 px-4">
        <Link href={user ? "/board" : "/"} className="flex min-w-0 items-baseline gap-2">
          <span className="font-serif text-xl font-semibold tracking-tight">OffCampus</span>
          {user && (
            <span className="border-l border-white/40 pl-2 text-xs font-semibold tracking-[0.14em] text-white/80 uppercase">
              {user.school.shortName}
            </span>
          )}
        </Link>

        {user ? (
          <nav className="flex shrink-0 items-center gap-1.5 text-sm sm:gap-3">
            <ShareSiteButton url={absoluteUrl("/")} />
            {isAdmin(user) && (
              <Link href="/admin" className="font-medium text-white/85 hover:text-white">
                Admin
              </Link>
            )}
            {isProfileComplete(user) && (
              <Link href="/notifications" aria-label={unread ? `Notifications, ${unread} new` : "Notifications"} className="relative">
                <Bell aria-hidden strokeWidth={1.75} className="size-5" />
                {unread > 0 && (
                  <span className="absolute -right-2 -top-1 min-w-4 rounded-full bg-white px-1 text-center text-[10px] font-bold leading-4 text-brand-700 ring-2 ring-brand-600">
                    {unread > 9 ? "9+" : unread}
                  </span>
                )}
              </Link>
            )}
            <Link href="/profile" aria-label="Your profile" className="shrink-0">
              {user.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={user.image} alt="" className="h-8 w-8 rounded-full object-cover ring-2 ring-white/70" />
              ) : (
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20"><User aria-hidden strokeWidth={1.75} className="size-4" /></span>
              )}
            </Link>
          </nav>
        ) : (
          <div className="flex items-center gap-2">
            <ShareSiteButton url={absoluteUrl("/")} />
            <Link href="/signin" className="rounded-full bg-white px-3 py-1.5 text-sm font-semibold text-brand-700">
              Sign in
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}
