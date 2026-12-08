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

    return prisma.user.create({
      data: { email, emailVerified: data.emailVerified, schoolId: school.id },
    });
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
      // We send the email ourselves so development can print it to the terminal.
      async sendVerificationRequest({ identifier, url }) {
        await sendEmail({ to: identifier, ...signInEmail(url) });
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
