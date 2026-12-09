import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Source_Sans_3, Source_Serif_4 } from "next/font/google";
import "./globals.css";
import { Header } from "@/components/Header";
import { RegisterServiceWorker } from "@/components/RegisterServiceWorker";
import { InstallAppBanner } from "@/components/InstallAppBanner";
import { PullToRefresh } from "@/components/PullToRefresh";
import { BadgeRefresh } from "@/components/BadgeRefresh";
import { AutoUpdate } from "@/components/AutoUpdate";
import { AppPushSync } from "@/components/AppPushSync";
import { BottomNav } from "@/components/BottomNav";
import { unreadChatCount } from "@/lib/chat";
import { getCurrentUser, isProfileComplete } from "@/lib/session";
import { kickScheduledJobs } from "@/lib/jobs";
import { DEFAULT_BRAND, brandColorOf } from "@/lib/brand";

// Fonts: a clean sans for text, a serif for page titles. Next.js downloads
// them at build time and serves them from our own site (no Google requests).
const sans = Source_Sans_3({ subsets: ["latin"], variable: "--font-source-sans", display: "swap" });
const serif = Source_Serif_4({ subsets: ["latin"], variable: "--font-source-serif", display: "swap" });

export const metadata: Metadata = {
  title: "OffCampus",
  description: "Split rides to the airport and beyond with verified students from your school.",
  appleWebApp: { capable: true, title: "OffCampus", statusBarStyle: "black-translucent" },
  icons: { icon: "/icon.svg", apple: "/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: DEFAULT_BRAND,
  viewportFit: "cover", // lets the colored header reach behind the iPhone notch
};

// The layout wraps every page. The app is designed phone-first: content sits in
// a narrow centered column that also looks fine on a laptop.
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // The tab bar only appears once someone can actually use the app.
  const user = await getCurrentUser();
  const showNav = Boolean(user && isProfileComplete(user));
  // Reminders and other timed jobs run in the background (at most every 5 min).
  if (user) kickScheduledJobs();
  // The school's color (see globals.css): signed-out pages use the default.
  const brand = brandColorOf(user?.school);

  return (
    <html lang="en" className={`${sans.variable} ${serif.variable}`} style={{ "--brand": brand } as React.CSSProperties}>
      <body className="min-h-dvh">
        <Header />
        <main className="mx-auto max-w-md px-4 pb-16">
          {/* "Get the app" (phones in a web browser only; hidden inside the app) */}
          <InstallAppBanner />
          {children}
        </main>
        <footer className={`mx-auto max-w-md px-4 text-center text-sm text-stone-600 ${showNav ? "pb-24" : "pb-10"}`}>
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
        {showNav && <BottomNav unread={await unreadChatCount(user!.id)} />}
        {/* Pull down from the top to refresh (inside the app only). */}
        <PullToRefresh />
        {/* Keeps the unread badges (bell, Messages) up to date. */}
        <BadgeRefresh />
        <RegisterServiceWorker />
        <AutoUpdate />
        <AppPushSync signedIn={showNav} />
      </body>
    </html>
  );
}
