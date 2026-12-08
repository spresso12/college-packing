import { LegalPage } from "@/components/LegalPage";

export const metadata = { title: "Privacy Policy · OffCampus" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy">
      <h2>What we collect</h2>
      <ul>
        <li>Your school email address (to verify you&apos;re a student). Never shown to other users.</li>
        <li>Profile: first name, class year, optional photo, optional bio, optional gender (only used for same-gender pools).</li>
        <li>Trips you post: destination, date, time window, party size, luggage, optional notes and flight info.</li>
        <li>Messages you send in pool chats, reports, blocks, and ratings.</li>
        <li>Optional emergency contact and phone number (phone is only shared with a pool if you opt in).</li>
        <li>Which apps you can pay with (for example Uber, Venmo). Shown to riders you could match with, so pools know how you&apos;ll split.</li>
        <li>On ride day: when you tap &ldquo;I&apos;m at the meeting spot&rdquo; your optional &ldquo;how to find me&rdquo; note, and, if you booked, the car&apos;s description and plate. Only your pool sees these. We never record your GPS location.</li>
        <li>Ride alerts you set (a place and a day), your notifications, and, if you turn on push, a technical address for your device that lets us send it notifications.</li>
        <li>Which invite link you signed up with, if any, and simple usage counts (for example, how many times an invite link was opened).</li>
      </ul>
      <h2>What we don&apos;t collect</h2>
      <ul>
        <li>We check that you&apos;re 18+ but don&apos;t store your date of birth.</li>
        <li>We don&apos;t track your live location.</li>
        <li>We don&apos;t handle payment details or account usernames. Cost splitting happens in Uber (Split Fare) or apps like Venmo.</li>
      </ul>
      <h2>Who sees what</h2>
      <ul>
        <li>Students at your school see your first name, photo, class year, bio, reliability score, and your trip&apos;s general destination and time window.</li>
        <li>Only members of a pool see its exact pickup spot, pickup time, and chat.</li>
        <li>Moderators can see reported content to keep the community safe.</li>
        <li>People who open an invite link see only totals (like &ldquo;6 rides to SFO&rdquo;), never names or trip details. A personal invite link shows your first name as the inviter.</li>
        <li>Places many students type in may become shared shortcuts (&ldquo;suggested hotspots&rdquo;). Street addresses never do.</li>
      </ul>
      <h2>Your choices</h2>
      <p>You can turn off ride emails and push notifications in your profile at any time. Sign-in emails are always sent.</p>
      <p>
        <strong>Deleting your account:</strong> Profile → Delete my account. Your upcoming trips are cancelled, and your
        name, photo, bio, phone numbers, payment apps, sign-ins, devices, alerts and notifications are erased. Past chat
        messages and ride records stay (shown as &ldquo;Former student&rdquo;) because other riders&apos; history depends on
        them, and safety reports are kept. If an account is suspended or banned, its email is kept so the ban still applies.
      </p>
      <p>[PLACEHOLDER: data export, retention periods, contact address, CCPA/state privacy rights. Lawyer to draft.]</p>
      <h2>Service providers</h2>
      <p>[PLACEHOLDER: list hosting (Vercel), database (Neon/Supabase), email (Resend), and the browser push services (Apple, Google, Mozilla) that deliver push notifications.]</p>
    </LegalPage>
  );
}
