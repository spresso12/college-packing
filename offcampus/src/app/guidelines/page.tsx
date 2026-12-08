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
        <li>Cancel as early as you can. Cancelling less than 3 hours before departure, or not showing up, lowers your reliability score.</li>
        <li>Pay your share to the booker promptly.</li>
      </ul>
      <h2>Be respectful and safe</h2>
      <ul>
        <li>No harassment, hate, threats, or unwanted advances, in chat or in the car.</li>
        <li>Keep conversations about the trip. No spam, selling, or recruiting.</li>
        <li>Check that the car and driver match what Uber/Lyft shows before getting in.</li>
        <li>If you ever feel unsafe, call 911 first, then report it in the app.</li>
      </ul>
      <h2>Enforcement</h2>
      <p>Moderators review reports. Breaking these rules can lead to a warning, suspension, or a permanent ban.</p>
    </LegalPage>
  );
}
