# Before public launch: review list

This list is updated after each milestone. None of it is legal advice. Items marked **⚖️** need a lawyer.

## Legal and liability
- [ ] **⚖️ Liability for matching strangers.** Terms of Service need a lawyer's real assumption of risk, limitation of liability, indemnity and arbitration clauses. Current pages are placeholders.
- [ ] **⚖️ Not a transportation provider.** Make sure no wording in the app or marketing ("we'll get you there") suggests OffCampus provides rides.
- [ ] **⚖️ Driver mode insurance.** Students carrying passengers for gas money can void personal auto insurance and may count as "for hire" under California CPUC rules. Don't launch driver mode without legal review, a cost-sharing cap (contribution ≤ actual costs), and license/insurance checks. The `DriverProfile` table is ready for this.
- [ ] **⚖️ 18+ only.** Age is self-reported at signup. Decide whether that's enough.
- [ ] **⚖️ Privacy policy.** Retention periods, deletion/export rights, CCPA, list of service providers.

## University name and logo
- [ ] **Stanford's name and trademarks.** Stanford restricts use of its name, logos and the color "Cardinal" by outside groups. OffCampus doesn't use the logo or Cardinal red and says it isn't affiliated, but check before using "Stanford" in marketing, the domain name, or app store listings. Contact Stanford's Office of Licensing / trademark office. Same for every school added later.
- [ ] Check Stanford's rules on soliciting students (dorm flyers, email lists) before the invite push.

## Technical
- [ ] **Email sending:** verify a sending domain in Resend and set `EMAIL_FROM`. `onboarding@resend.dev` only delivers to your own Resend account email.
- [ ] **Profile photos** are stored as small data URLs in Postgres (fine for an MVP). Move them to file storage (e.g. Vercel Blob or S3) before the user base grows.
- [ ] **Exact-domain matching:** only `@stanford.edu` is accepted, not subdomains like `@alumni.stanford.edu`. Decide whether alumni should be allowed.
- [ ] **Rate limits** on sign-in emails (Milestone 5). Until then, someone could trigger lots of sign-in emails.
- [ ] Back up the production database (Neon/Supabase have point-in-time restore on paid plans).
