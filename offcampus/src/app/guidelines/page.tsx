import { LegalPage } from "@/components/LegalPage";

export const metadata = { title: "Community Guidelines · OffCampus" };

export default function GuidelinesPage() {
  return (
    <LegalPage title="Community Guidelines">
      <p>OffCampus works because students trust each other. Please:</p>
      <h2>Be real</h2>
      <ul>
        <li>Use your real first name and a clear photo of your face.</li>
        <li>One account per person. No sharing accounts.</li>
      </ul>
      <h2>Be reliable</h2>
      <ul>
        <li>Only post trips you&apos;re actually planning.</li>
        <li>Cancel as early as you can. Leaving a pool is free until 3 hours before the ride. After that it&apos;s a late cancel (−10 reliability).</li>
        <li>Show up. Riders can report a no-show (−20 reliability). Moderators can undo reports that turn out to be wrong.</li>
        <li>Pay your share: accept the Uber Split Fare invite, or pay the booker back right away. If the booker reports an unpaid share, you lose 15 points until it&apos;s paid.</li>
        <li>Every finished ride adds +2, so your score recovers over time.</li>
      </ul>
      <h2>Be respectful and safe</h2>
      <ul>
        <li>No harassment, hate, threats, or unwanted advances, in chat or in the car.</li>
        <li>Keep conversations about the trip. No spam, selling, or recruiting.</li>
        <li>Check that the car and driver match what Uber/Lyft shows before getting in.</li>
        <li>Late-night and early-morning rides use safe-ride check-ins: tap &ldquo;picked up&rdquo; and &ldquo;arrived&rdquo;. You can also share a live status link with a friend.</li>
        <li>You can choose a same-gender ride, block anyone, and report anything from their trip, the pool page or a chat message.</li>
        <li>If you ever feel unsafe, call 911 first, then report it in the app.</li>
      </ul>
      <h2>Enforcement</h2>
      <p>Moderators review reports. Breaking these rules can lead to a warning, suspension, or a permanent ban.</p>
    </LegalPage>
  );
}
