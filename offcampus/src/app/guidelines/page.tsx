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
        <li>Cancel as early as you can, so the others can find another ride. Leave in the app and pick why, so your group knows. If you leave at the last minute, the riders still in the ride can review you, and that lowers your reliability score. A changed or delayed flight never counts against you.</li>
        <li>Show up at the meeting spot and press &ldquo;I&apos;ve arrived&rdquo;. OffCampus doesn&apos;t call a car for you: once everyone is there, one of you calls an Uber or Lyft. Don&apos;t call it before you&apos;ve all met up. Be on time: after the leave time, riders can review you as late or as never showing up, which lowers your score. Moderators can undo reviews that turn out to be wrong.</li>
        <li>Pay your share. OffCampus doesn&apos;t handle money: you pay each other back with Uber Split Fare, Venmo, Cash App or Zelle (you only match with people you can pay). If a rider reviews you as not paying your share, your score goes to 0.</li>
        <li>Everyone starts at 100/100, and it can only go down. Until your first ride it also says &ldquo;New rider&rdquo;. Only riders in your ride can lower it, by reviewing you. Two no-shows or unpaid shares in 90 days sends your account to a moderator.</li>
      </ul>
      <h2>Be respectful and safe</h2>
      <ul>
        <li>No harassment, hate, threats, or unwanted advances, in chat or in the car.</li>
        <li>Keep conversations about the trip. No spam, selling, or recruiting.</li>
        <li>Check that the car and driver match what Uber/Lyft shows before getting in.</li>
        <li>Late-night and early-morning rides use safe-ride check-ins: tap &ldquo;picked up&rdquo; and &ldquo;arrived&rdquo;. You can also share a live status link with a friend.</li>
        <li>Women can choose a women-only ride. You never have to ride with anyone: just don&apos;t accept their request.</li>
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
