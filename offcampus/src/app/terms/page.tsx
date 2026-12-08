import Link from "next/link";
import { LegalPage } from "@/components/LegalPage";
import { supportEmail } from "@/lib/site";

export const metadata = { title: "Terms of Service · OffCampus" };

// Draft terms. Have a lawyer review them before a public launch
// (see LAUNCH_CHECKLIST.md → Legal and liability).
export default function TermsPage() {
  const email = supportEmail();
  return (
    <LegalPage title="Terms of Service" updated="December 7, 2026">
      <p>
        These terms are an agreement between you and OffCampus (&ldquo;we&rdquo;, &ldquo;us&rdquo;). By creating an
        account or using OffCampus on the web or in our app, you agree to them. If you don&apos;t agree, don&apos;t use
        OffCampus.
      </p>

      <h2>1. What OffCampus is (and isn&apos;t)</h2>
      <p>
        OffCampus is a coordination tool. It helps students at the same school find each other to share rides they
        arrange themselves. <strong>OffCampus does not provide transportation.</strong> We are not a transportation
        company. We don&apos;t employ, screen or vet drivers. We don&apos;t book rides, and we don&apos;t process or hold
        payments.
      </p>

      <h2>2. Who can use OffCampus</h2>
      <ul>
        <li>You must be at least 18 years old.</li>
        <li>You must sign up with your own email address at a participating school, and have only one account.</li>
        <li>The information in your profile must be true. Use your real first name.</li>
        <li>You can&apos;t use OffCampus if we have suspended or banned your account.</li>
      </ul>

      <h2>3. Your account</h2>
      <p>
        You sign in with a link or code sent to your school email. Keep access to that email secure and don&apos;t share
        sign-in codes. You&apos;re responsible for what happens on your account. Tell us at {email} if you think someone
        else is using it.
      </p>

      <h2>4. Rides and payments are between students</h2>
      <ul>
        <li>You alone decide whether to ride with anyone you meet through OffCampus.</li>
        <li>
          Rides booked with Uber, Lyft or any other service are provided by that service under its own terms. We
          aren&apos;t responsible for the ride, the driver, the vehicle or the fare.
        </li>
        <li>
          Splitting the cost is an agreement between the riders. We aren&apos;t a party to it, and we don&apos;t guarantee
          that anyone will pay their share. Payment apps like Venmo work under their own terms.
        </li>
        <li>
          We don&apos;t guarantee that a match, a pool or a ride will happen, or that anyone will show up on time. Fare
          estimates are rough guesses.
        </li>
        <li>
          Reliability scores, ratings and &ldquo;track records&rdquo; reflect what students reported. They aren&apos;t a
          background check or a guarantee of anyone&apos;s behavior.
        </li>
      </ul>

      <h2>5. Safety</h2>
      <p>
        A school email shows that someone is a student. It doesn&apos;t mean we have checked their identity, record or
        driving. Use your judgment: meet in public at the suggested spots, check the car and plate before you get in, and
        tell someone where you&apos;re going. <strong>In an emergency, call 911.</strong> OffCampus isn&apos;t an emergency
        service and doesn&apos;t monitor rides as they happen.
      </p>

      <h2>6. How you must behave, and what you post</h2>
      <ul>
        <li>
          Follow the <Link href="/guidelines">Community Guidelines</Link>. Don&apos;t harass, threaten, discriminate
          against, scam or endanger anyone. Don&apos;t use OffCampus for anything illegal, or to run a paid driving
          business.
        </li>
        <li>
          You own what you post (your profile, trips and messages). You give us permission to store it and show it to
          the people the app shows it to, only to run OffCampus.
        </li>
        <li>
          We may remove content and suspend or ban accounts that break these terms or the guidelines, or that put others
          at risk. We may do this without notice.
        </li>
        <li>
          Don&apos;t try to break, overload, scrape or get around the app&apos;s security or limits, or use bots or
          other people&apos;s accounts.
        </li>
      </ul>

      <h2>7. Risks you accept</h2>
      <p>
        Sharing a ride with people you don&apos;t know has risks, including delays, missed flights, lost belongings,
        disputes about money, accidents and injury. You accept these risks when you choose to share a ride. We aren&apos;t
        responsible for the actions of other users or of any driver or ride service.
      </p>

      <h2>8. No warranties</h2>
      <p>
        OffCampus is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo;. As far as the law allows, we make no
        promises of any kind, express or implied, including that the app will be error-free, available at all times, or
        fit for a particular purpose. That includes matches, meeting spots, estimates and notifications.
      </p>

      <h2>9. Limits on our liability</h2>
      <p>
        As far as the law allows, we won&apos;t be liable for any indirect, incidental, special, consequential or
        punitive damages, or for lost money, time, flights or data, that come from using OffCampus or from other users or
        rides. In every case, our total liability to you is limited to $100. Some places don&apos;t allow these limits,
        so they may not all apply to you.
      </p>

      <h2>10. Your responsibility to us</h2>
      <p>
        If you break these terms or the law, or harm someone through OffCampus, you agree to cover our reasonable costs
        (including legal fees) from claims made against us because of it.
      </p>

      <h2>11. Ending your account</h2>
      <p>
        You can delete your account at any time: Profile → Delete my account. We may suspend or end accounts as
        described above. Sections 4, 7, 8, 9, 10 and 12 still apply after an account ends.
      </p>

      <h2>12. Disputes</h2>
      <p>
        If you have a problem with OffCampus, email {email} first, and we&apos;ll try to sort it out. These terms are
        governed by the laws of the State of California. Any dispute goes to the state or federal courts in Santa
        Clara County, California, unless it qualifies for small claims court.
      </p>

      <h2>13. If you use the iPhone app</h2>
      <p>
        These terms are between you and OffCampus, not Apple. Apple isn&apos;t responsible for the app, its content,
        maintenance or support, or any claims about it. Apple and its subsidiaries are third-party beneficiaries of these
        terms and may enforce them against you. You also agree to Apple&apos;s Media Services terms.
      </p>

      <h2>14. Not affiliated with any university</h2>
      <p>
        OffCampus is an independent service. It isn&apos;t affiliated with, endorsed by or sponsored by any university.
        School names are used only to show which students can join.
      </p>

      <h2>15. Changes to these terms</h2>
      <p>
        We may update these terms. For important changes, we&apos;ll tell you in the app or by email before they take
        effect. If you keep using OffCampus after that, you accept the new terms.
      </p>

      <h2>Contact</h2>
      <p>
        Questions? Email <a href={`mailto:${email}`}>{email}</a>.
      </p>
    </LegalPage>
  );
}
