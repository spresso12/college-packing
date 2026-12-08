import Link from "next/link";
import { getCurrentUser, isAdmin } from "@/lib/session";

export async function Header() {
  const user = await getCurrentUser();

  return (
    <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-md items-center justify-between px-4">
        <Link href={user ? "/home" : "/"} className="text-lg font-extrabold tracking-tight text-indigo-600">
          OffCampus
        </Link>

        {user ? (
          <nav className="flex items-center gap-3 text-sm">
            {isAdmin(user) && (
              <Link href="/admin/hotspots" className="font-medium text-slate-600">
                Admin
              </Link>
            )}
            <Link href="/profile" aria-label="Your profile">
              {user.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={user.image} alt="" className="h-8 w-8 rounded-full object-cover" />
              ) : (
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-200">👤</span>
              )}
            </Link>
          </nav>
        ) : (
          <Link href="/signin" className="text-sm font-semibold text-indigo-600">
            Sign in
          </Link>
        )}
      </div>
    </header>
  );
}
