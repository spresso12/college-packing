import { LegalPage } from "@/components/LegalPage";
import { supportEmail } from "@/lib/site";

export const metadata = { title: "Community Guidelines · OffCampus" };

export default function GuidelinesPage() {
  const email = supportEmail();
  return (
    <LegalPage title="Community Guidelines">
      <p>OffCampus works because students trust each other. Please:</p>
      <h2>Be real</h2>
      <ul>
        <li>Use your real first name. If you add a photo, make it a clear photo of your face.</li>
        <li>One account per person. No sharing accounts.</li>
      </ul>
      <h2>Be reliable</h2>
      <ul>
        <li>Only post trips you&apos;re actually planning.</li>
        <li>Cancel as early as you can, so the others can find another ride. Leave in the app and pick why, so your group knows. Leaving 3+ hours before the ride is free; less than 3 hours before costs 10 points (−10), because the others may not find another ride in time. A delayed flight on the way back from the airport is free, 2 times every 90 days (after that, it counts like any other late leave). Not showing up without telling anyone is a no-show (−50).</li>
        <li>Show up at the meeting spot and tap &ldquo;I&apos;m at the meeting spot&rdquo;. OffCampus doesn&apos;t call a car for you: once everyone is there, one of you calls an Uber or Lyft. Don&apos;t call it before you&apos;ve all met up. Be on time: riders can report you as late (−20 reliability) or as a no-show (−50). Moderators can undo reports that turn out to be wrong.</li>
        <li>Pay your share. OffCampus doesn&apos;t handle money: you pay each other back with Uber Split Fare, Venmo, Cash App or Zelle (you only match with people you can pay). If a rider reports that you didn&apos;t pay, you lose 100 points.</li>
        <li>Everyone starts at 100/100 (shown as &ldquo;New rider&rdquo; until your first ride). Only riders you rode with can lower it, and only by reporting a problem. Rude or unsafe behavior goes to moderators, who can suspend the account. Two no-shows or unpaid shares in 90 days sends your account to a moderator.</li>
        <li>Every finished ride adds +2, so your score recovers over time.</li>
      </ul>
      <h2>Be respectful and safe</h2>
      <ul>
        <li>No harassment, hate, threats, or unwanted advances, in chat or in the car.</li>
        <li>Keep conversations about the trip. No spam, selling, or recruiting.</li>
        <li>Check that the car and driver match what Uber/Lyft shows before getting in.</li>
        <li>Late-night and early-morning rides use safe-ride check-ins: tap &ldquo;picked up&rdquo; and &ldquo;arrived&rdquo;. You can also share a live status link with a friend.</li>
        <li>Women can choose a women-only ride. You never have to ride with anyone: just don&apos;t accept their request. Report anything from their trip, the pool page or a chat message.</li>
        <li>If you ever feel unsafe, call 911 first, then report it in the app.</li>
      </ul>
      <h2>Enforcement</h2>
      <p>Moderators review reports. Breaking these rules can lead to a warning, suspension, or a permanent ban.</p>
      {/* This page is the App Store "Support URL", so it must show how to reach us. */}
      <h2>Help and contact</h2>
      <p>
        Questions, problems or feedback? Email <a href={`mailto:${email}`}>{email}</a>. We usually reply within a day.
      </p>
    </LegalPage>
  );
}
