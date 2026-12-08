import Link from "next/link";
import { LegalPage } from "@/components/LegalPage";
import { supportEmail } from "@/lib/site";

export const metadata = { title: "Privacy Policy · OffCampus" };

// Draft policy. Keep it in step with what the app really collects, and have a
// lawyer review it before a public launch.
export default function PrivacyPage() {
  const email = supportEmail();
  return (
    <LegalPage title="Privacy Policy" updated="December 8, 2026">
      <p>
        This policy explains what OffCampus collects, why, and who can see it. It covers our website and our iPhone app.
        The short version: we collect what&apos;s needed to match you with other students and keep rides safe. We
        don&apos;t sell your data, show ads or track you across other apps.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li><strong>Your school email address</strong>, to check that you&apos;re a student and to sign you in. Never shown to other users.</li>
        <li><strong>Profile:</strong> first name, class year, optional photo, optional bio, and optional gender (only used for women-only rides, never shown).</li>
        <li><strong>Payment apps you can use</strong> (for example Uber, Venmo). Shown to riders you could match with, so a pool knows how you&apos;ll split. We never see your payment accounts or card details.</li>
        <li><strong>Trips you post:</strong> destination, date, time window, party size, luggage, preferred meeting spot, and optional notes and flight details.</li>
        <li><strong>Pools and ride day:</strong> pools you join, pool chat messages, your meeting-spot check-in and &ldquo;how to find me&rdquo; note, the car description the booker adds, and whether you marked your share paid.</li>
        <li><strong>Trust and safety:</strong> ratings, reliability events (finished rides, late cancels, no-shows, unpaid shares), reports, blocks, and moderator notes.</li>
        <li><strong>Optional phone number</strong> you can choose to share with one pool.</li>
        <li><strong>Your location, only while you use Near me:</strong> when you tap &ldquo;Start looking&rdquo;, we keep your location, rounded to about 100 meters, for the wait time you pick (10 to 90 minutes). It&apos;s deleted when you stop looking or the time runs out. We also make a short ride back to campus for you, from the place you&apos;re at (like an airport) or &ldquo;Off campus&rdquo;, that works like any ride you post. When you open Rides, the app may check on your phone whether you&apos;re at an airport (only if you already allowed location). That check doesn&apos;t send your location to us.</li>
        <li><strong>Airport alerts (iPhone app, only if you turn them on):</strong> your iPhone notices when you arrive at an airport and shows you a notification. This happens on your phone: nothing about where you are is sent to us unless you then choose to start looking on Near me. You can turn it off on Near me or in Settings.</li>
        <li><strong>Notifications:</strong> your ride alerts, your notification history, email settings, and, if you turn on push, a technical address for your device.</li>
        <li><strong>Invites and usage:</strong> which invite link you joined with, if any, and simple counts such as how often an invite link was opened.</li>
        <li><strong>Technical data:</strong> your IP address, used only to limit sign-in attempts and kept for up to 48 hours, plus standard server logs kept by our hosting provider. We use a few essential cookies: one keeps you signed in, one remembers an invite code (7 days), and one remembers your email while you type a sign-in code (15 minutes). We don&apos;t use advertising or tracking cookies.</li>
      </ul>

      <h2>What we don&apos;t collect</h2>
      <ul>
        <li>We check that you&apos;re 18 or older, but we don&apos;t store your date of birth.</li>
        <li>We don&apos;t track your location in the background or keep a history of where you&apos;ve been. Near me only uses it while you&apos;re looking (see above).</li>
        <li>We don&apos;t collect payment details or your Uber, Lyft or Venmo account details.</li>
      </ul>

      <h2>How we use it</h2>
      <ul>
        <li>To run OffCampus: matching trips, forming pools, picking meeting spots, chat, and estimating fares.</li>
        <li>To send you sign-in emails and the ride notifications you&apos;ve turned on.</li>
        <li>To keep the community safe: reliability scores, handling reports, and stopping spam and abuse.</li>
        <li>To improve OffCampus, using totals (for example, how many trips matched), not individual tracking.</li>
      </ul>

      <h2>Who sees what</h2>
      <ul>
        <li>Students at your school see your first name, photo, class year, bio, payment apps, reliability score and track record, and each trip&apos;s general destination and time window.</li>
        <li>While you look on Near me, other students at your school who are also looking nearby see your first name, photo, class year, how many of you there are, about how far away you are (like &ldquo;about 1 mile away&rdquo;) and how much longer you&apos;ll wait. Never your exact location.</li>
        <li>Only members of a pool see its exact meeting spot, pickup time, chat, check-ins, &ldquo;how to find me&rdquo; notes and car description.</li>
        <li>If you share a &ldquo;follow my trip&rdquo; link, whoever has the link sees your ride&apos;s status until you turn it off or 12 hours after the ride.</li>
        <li>People who open an invite link see only totals (like &ldquo;6 rides to San Francisco International Airport&rdquo;), never names or trip details. Your personal invite link shows your first name as the inviter.</li>
        <li>Places many students type in can become shared shortcuts (&ldquo;suggested places&rdquo;). Street addresses never do.</li>
        <li>Our moderators can see reports, the content involved, and account details needed to act on them.</li>
      </ul>

      <h2>Service providers</h2>
      <p>We use a few companies to run OffCampus. They process data only on our behalf:</p>
      <ul>
        <li><strong>Vercel</strong>: hosts the website and app.</li>
        <li><strong>Neon</strong>: hosts our database.</li>
        <li><strong>Resend</strong>: sends our emails.</li>
        <li><strong>Apple, Google and Mozilla</strong>: deliver push notifications to your device, if you turn them on.</li>
        <li><strong>Google Fonts</strong>: our fonts are bundled with the site, so pages don&apos;t contact Google.</li>
      </ul>
      <p>
        We also share information if the law requires it, or if we believe in good faith it&apos;s needed to protect
        someone&apos;s safety. If OffCampus is ever merged or sold, this policy would still cover your data, and we&apos;d
        tell you first. <strong>We never sell your personal information</strong>, and we don&apos;t share it for
        advertising.
      </p>

      <h2>How long we keep it</h2>
      <ul>
        <li>Your account and profile: until you delete your account.</li>
        <li>Sign-in links and codes: 15 minutes. IP-based sign-in limits: up to 48 hours.</li>
        <li>Trips, pools and chat messages: kept after you delete your account, without your name, because other riders&apos; ride history depends on them.</li>
        <li>Reports, blocks and moderator records: as long as needed to keep the community safe and meet legal obligations, even after an account is deleted.</li>
      </ul>

      <h2>Your choices and rights</h2>
      <ul>
        <li><strong>See and fix your data:</strong> you can edit your profile and payment apps any time in Profile.</li>
        <li><strong>Notifications:</strong> turn ride emails and push off in Profile. Sign-in emails are always sent.</li>
        <li>
          <strong>Delete your account:</strong> Profile → Delete my account. Your upcoming trips are cancelled, and your
          name, photo, bio, phone numbers, payment apps, sign-ins, devices, alerts and notifications are erased. Past chat
          messages and ride records stay, shown as &ldquo;Former student&rdquo;. Safety reports are kept. If an account is
          suspended or banned, its email is kept so the ban still applies.
        </li>
        <li><strong>Get a copy of your data:</strong> email {email}. We&apos;ll reply within 30 days.</li>
        <li>
          <strong>California residents</strong> (and people in other states with privacy laws) have the right to know,
          get a copy of, correct and delete their personal information, and not to be treated differently for using
          these rights. We don&apos;t sell or share personal information for cross-context advertising. To make a
          request, email {email}.
        </li>
      </ul>

      <h2>Security</h2>
      <p>
        We use encrypted connections (HTTPS), sign-in links instead of passwords, access limits for moderators, and
        reputable providers. No system is perfectly secure. If something goes wrong that affects your data, we&apos;ll
        tell you as the law requires.
      </p>

      <h2>Age</h2>
      <p>OffCampus is only for people 18 and older. We don&apos;t knowingly collect data from anyone younger. If we find out we have, we delete it.</p>

      <h2>Changes</h2>
      <p>If we change this policy in an important way, we&apos;ll tell you in the app or by email first.</p>

      <h2>Contact</h2>
      <p>
        Questions or requests: <a href={`mailto:${email}`}>{email}</a>. See also our{" "}
        <Link href="/terms">Terms of Service</Link>.
      </p>
    </LegalPage>
  );
}
