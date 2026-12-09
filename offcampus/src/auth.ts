// Auth.js setup: passwordless sign-in with a link sent to the student's
// school email. Clicking the link proves they own a @<school domain> address.
//
// Docs: https://authjs.dev
import NextAuth from "next-auth";
import Resend from "next-auth/providers/resend";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { prisma } from "@/lib/db";
import { findSchoolForEmail } from "@/lib/school";
import { sendEmail, signInEmail } from "@/lib/email";
import { cookies } from "next/headers";
import { INVITE_COOKIE, newInviteCode } from "@/lib/invites";

/** The invite (from an /join/CODE link) that brought this browser here, if any. */
async function inviteFromCookie(schoolId: string): Promise<string | null> {
  try {
    const code = (await cookies()).get(INVITE_COOKIE)?.value;
    if (!code) return null;
    const invite = await prisma.invite.findFirst({ where: { code, schoolId, isActive: true }, select: { id: true } });
    return invite?.id ?? null;
  } catch {
    return null; // never block sign-up over an invite
  }
}

// The Prisma adapter saves users, sessions and sign-in tokens in our database.
// We override `createUser` so every new user is attached to their school.
const baseAdapter = PrismaAdapter(prisma);

const adapter: typeof baseAdapter = {
  ...baseAdapter,
  async createUser(data) {
    const email = data.email.toLowerCase();
    const school = await findSchoolForEmail(email);
    // The signIn callback below already blocks unknown domains; this is a backstop.
    if (!school) throw new Error("No school uses this email domain.");

    const invitedById = await inviteFromCookie(school.id);
    return prisma.user.create({
      data: { email, emailVerified: data.emailVerified, schoolId: school.id, invitedById },
    });
  },
  // Only one code works at a time per address: asking for a new one cancels
  // the older ones (so nobody can pile up codes to guess at).
  async createVerificationToken(token) {
    await prisma.verificationToken.deleteMany({ where: { identifier: token.identifier } });
    return baseAdapter.createVerificationToken!(token);
  },
};

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter,
  // Sessions are stored in the database (the `Session` table), so we can
  // sign someone out everywhere by deleting their rows.
  session: { strategy: "database" },
  // Needed when deployed behind Vercel's proxy.
  trustHost: true,
  providers: [
    Resend({
      from: process.env.EMAIL_FROM ?? "OffCampus <onboarding@resend.dev>",
      maxAge: 15 * 60, // sign-in links expire after 15 minutes
      // The token is an 8-character code (like K7Q2MX4P) instead of a long
      // random string, so it can also be TYPED into the app. That matters on
      // iPhone: tapping the email link opens Safari, not the OffCampus app.
      // (31^8 ≈ 850 billion codes, valid 15 minutes: too many to guess.)
      generateVerificationToken: newInviteCode,
      // We send the email ourselves so development can print it to the terminal.
      async sendVerificationRequest({ identifier, url, token }) {
        // School email security (like Stanford's) opens every link in an email
        // to scan it, which would use up the one-time link before the student
        // taps it. So the email links to /signin/confirm, a page with a
        // "Sign in" button. Scanners open pages but never press buttons.
        const link = new URL(url);
        const confirm = new URL("/signin/confirm", link.origin);
        confirm.search = link.search;
        await sendEmail({ to: identifier, ...signInEmail(confirm.toString(), token) });
      },
    }),
  ],
  pages: {
    signIn: "/signin",
    verifyRequest: "/signin/check-email",
    error: "/signin", // errors show as /signin?error=...
  },
  callbacks: {
    // Runs when someone asks for a sign-in link AND when they click it.
    // Returning false or a URL stops the sign-in.
    async signIn({ user }) {
      if (!user.email) return false;

      const school = await findSchoolForEmail(user.email);
      if (!school) return "/signin?error=school";

      const existing = await prisma.user.findUnique({
        where: { email: user.email.toLowerCase() },
        select: { status: true },
      });
      if (existing && (existing.status === "BANNED" || existing.status === "SUSPENDED")) {
        return "/signin?error=suspended";
      }
      return true;
    },
  },
});
