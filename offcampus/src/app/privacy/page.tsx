import { LegalPage } from "@/components/LegalPage";

export const metadata = { title: "Privacy Policy · OffCampus" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy">
      <h2>What we collect</h2>
      <ul>
        <li>Your school email address (to verify you&apos;re a student). Never shown to other users.</li>
        <li>Profile: first name, photo, class year, optional bio, optional gender (only used for same-gender pools).</li>
        <li>Trips you post: destination, date, time window, party size, luggage, optional notes and flight info.</li>
        <li>Messages you send in pool chats, reports, blocks, and ratings.</li>
        <li>Optional emergency contact and phone number (phone is only shared with a pool if you opt in).</li>
      </ul>
      <h2>What we don&apos;t collect</h2>
      <ul>
        <li>We check that you&apos;re 18+ but don&apos;t store your date of birth.</li>
        <li>We don&apos;t track your live location.</li>
        <li>We don&apos;t handle payment details. Cost splitting happens in apps like Venmo.</li>
      </ul>
      <h2>Who sees what</h2>
      <ul>
        <li>Students at your school see your first name, photo, class year, bio, reliability score, and your trip&apos;s general destination and time window.</li>
        <li>Only members of a pool see its exact pickup spot, pickup time, and chat.</li>
        <li>Moderators can see reported content to keep the community safe.</li>
      </ul>
      <h2>Your choices</h2>
      <p>[PLACEHOLDER: account deletion, data export, retention periods, contact address, CCPA/state privacy rights. Lawyer to draft.]</p>
      <h2>Service providers</h2>
      <p>[PLACEHOLDER: list hosting (Vercel), database (Neon/Supabase), email (Resend).]</p>
    </LegalPage>
  );
}
