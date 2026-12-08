import { prisma } from "@/lib/db";
import { domainFromEmail } from "@/lib/email-domain";

/** Finds the active school whose email domain matches this address, or null. */
export async function findSchoolForEmail(email: string) {
  const domain = domainFromEmail(email);
  if (!domain) return null;
  return prisma.school.findFirst({ where: { emailDomain: domain, isActive: true } });
}
