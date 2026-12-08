// Invite links and QR codes ("Join OffCampus: offcampus.app/join/K7Q2MX4P").
//
// Every student gets a personal link to share; admins can make labeled links
// for dorms and clubs ("Branner Hall group chat") to see which ones work.
// When someone opens a link, the code is remembered in a cookie until they
// sign up, then saved as `User.invitedById`.
import { randomInt } from "node:crypto";
import QRCode from "qrcode";
import { prisma } from "@/lib/db";

export const INVITE_COOKIE = "oc_invite";
// No 0/O or 1/I/L, so codes are easy to read off a poster.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function newInviteCode(): string {
  return Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
}

export function isInviteCode(code: string): boolean {
  return /^[A-Z0-9]{8}$/.test(code);
}

/** The student's own invite link (made the first time they ask for it). */
export async function personalInvite(user: { id: string; schoolId: string }) {
  const existing = await prisma.invite.findFirst({ where: { createdById: user.id, label: null } });
  if (existing) return existing;
  return prisma.invite.create({ data: { code: newInviteCode(), schoolId: user.schoolId, createdById: user.id } });
}

/** A QR code for a URL, as an SVG string (scales to any size, prints sharply). */
export async function qrSvg(url: string): Promise<string> {
  return QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#2e2d29", light: "#ffffff" } });
}
