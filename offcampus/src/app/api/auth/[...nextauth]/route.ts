// Auth.js handles every URL under /api/auth (sending codes, checking them, signing out).
//
// The app's own sign-in page already limits how often codes are sent and
// tried, but these addresses can also be called directly. So the same limits
// are applied here too:
//   - sending a code: 5 per email address and 20 per network per hour
//   - checking a code: 15 tries per address (60 per network) per 15 minutes;
//     past that, every code for the address stops working.
import { NextResponse, type NextRequest } from "next/server";
import { handlers } from "@/auth";
import { prisma } from "@/lib/db";
import { HOUR, isRateLimited, MINUTE } from "@/lib/rate-limit";

function ipOf(req: NextRequest): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

function tooMany(req: NextRequest) {
  return NextResponse.redirect(new URL("/signin?error=too_many", req.nextUrl.origin), 303);
}

export async function GET(req: NextRequest) {
  // Checking a code (from the email link, or typed in).
  if (req.nextUrl.pathname.endsWith("/callback/resend")) {
    const email = (req.nextUrl.searchParams.get("email") ?? "").trim().toLowerCase();
    const limited =
      (await isRateLimited(`signin-check:${email}`, 15, 15 * MINUTE)) ||
      (await isRateLimited(`signin-check-ip:${ipOf(req)}`, 60, 15 * MINUTE));
    if (limited) {
      // Someone may be guessing: cancel every code for this address.
      if (email) await prisma.verificationToken.deleteMany({ where: { identifier: email } });
      return tooMany(req);
    }
  }
  return handlers.GET(req);
}

export async function POST(req: NextRequest) {
  // Asking for a code without going through the sign-in page.
  if (req.nextUrl.pathname.endsWith("/signin/resend")) {
    const form = await req.clone().formData().catch(() => null);
    const email = String(form?.get("email") ?? "").trim().toLowerCase();
    const limited =
      (await isRateLimited(`signin-email:${email}`, 5, HOUR)) || (await isRateLimited(`signin-ip:${ipOf(req)}`, 20, HOUR));
    if (limited) return tooMany(req);
  }
  return handlers.POST(req);
}
