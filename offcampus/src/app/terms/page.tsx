import { LegalPage } from "@/components/LegalPage";

export const metadata = { title: "Terms of Service · OffCampus" };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service">
      <h2>1. What OffCampus is (and isn&apos;t)</h2>
      <p>
        OffCampus is a coordination tool. It helps students at the same school find each other to share rides they
        arrange themselves. <strong>OffCampus does not provide transportation</strong>, is not a transportation
        company, does not employ or vet drivers, does not book rides, and does not process payments.
      </p>
      <h2>2. Eligibility</h2>
      <ul>
        <li>You must be at least 18 years old.</li>
        <li>You must have a valid email address at a participating school and keep only one account.</li>
      </ul>
      <h2>3. Your responsibility</h2>
      <p>
        You decide whether to ride with anyone you meet through OffCampus. Rides booked with Uber, Lyft or any other
        service are governed by that service&apos;s terms. Cost splits are agreements between members; OffCampus
        is not a party to them.
      </p>
      <h2>4. Assumption of risk and limitation of liability</h2>
      <p>
        [PLACEHOLDER: assumption of risk, disclaimer of warranties, limitation of liability, indemnification,
        dispute resolution, governing law. Lawyer to draft.]
      </p>
      <h2>5. Conduct</h2>
      <p>You agree to follow the Community Guidelines. We may suspend accounts that break them.</p>
      <h2>6. Not affiliated with any university</h2>
      <p>
        OffCampus is an independent service and is not affiliated with, endorsed by, or sponsored by any university.
        School names are used only to identify which students can join.
      </p>
      <h2>7. Changes</h2>
      <p>We may update these terms. We&apos;ll tell you about significant changes in the app or by email.</p>
    </LegalPage>
  );
}
