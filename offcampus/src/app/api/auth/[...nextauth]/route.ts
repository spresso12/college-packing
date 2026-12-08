// Auth.js handles every URL under /api/auth (sending links, verifying them, signing out).
import { handlers } from "@/auth";

export const { GET, POST } = handlers;
