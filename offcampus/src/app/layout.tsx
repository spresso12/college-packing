import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";
import { Header } from "@/components/Header";
import { RegisterServiceWorker } from "@/components/RegisterServiceWorker";
import { BottomNav } from "@/components/BottomNav";
import { getCurrentUser, isProfileComplete } from "@/lib/session";

export const metadata: Metadata = {
  title: "OffCampus",
  description: "Split rides to the airport and beyond with verified students from your school.",
  appleWebApp: { capable: true, title: "OffCampus", statusBarStyle: "default" },
  icons: { icon: "/icon.svg", apple: "/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#4f46e5",
};

// The layout wraps every page. The app is designed phone-first: content sits in
// a narrow centered column that also looks fine on a laptop.
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // The tab bar only appears once someone can actually use the app.
  const user = await getCurrentUser();
  const showNav = Boolean(user && isProfileComplete(user));

  return (
    <html lang="en">
      <body className="min-h-dvh">
        <Header />
        <main className="mx-auto max-w-md px-4 pb-16">{children}</main>
        <footer className={`mx-auto max-w-md px-4 text-center text-xs text-slate-500 ${showNav ? "pb-24" : "pb-10"}`}>
          <p>
            OffCampus helps students coordinate shared rides. It does not provide transportation and is not
            affiliated with any university.
          </p>
          <p className="mt-2 space-x-3">
            <Link href="/terms">Terms</Link>
            <Link href="/privacy">Privacy</Link>
            <Link href="/guidelines">Guidelines</Link>
          </p>
        </footer>
        {showNav && <BottomNav />}
        <RegisterServiceWorker />
      </body>
    </html>
  );
}
