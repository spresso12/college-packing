"use server";
import { revalidatePath } from "next/cache";
import { clearTestInbox, testInboxOn } from "@/lib/test-inbox";

/** "Empty the inbox" (test inbox only). */
export async function emptyTestInbox() {
  if (!testInboxOn()) return; // never on the live site
  clearTestInbox();
  revalidatePath("/test-inbox");
}
