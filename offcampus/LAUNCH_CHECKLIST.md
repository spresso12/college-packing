# Before public launch: review list

This list is updated after each milestone. None of it is legal advice. Items marked **⚖️** need a lawyer.

## Legal and liability
- [ ] **⚖️ Liability for matching strangers.** Full drafts of the Terms and Privacy Policy are written (assumption of risk, no warranties, $100 liability cap, indemnity, California law, Apple terms, CCPA rights). A lawyer still needs to review them, especially whether to add an arbitration clause. Set SUPPORT_EMAIL so the contact address is real.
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
- [ ] **Rate limits** are stored in the database (`RateLimitHit`). The sign-in limit per network uses the `x-forwarded-for` header, which Vercel sets reliably. Behind another host, check that it can't be faked.
- [ ] **Place search provider.** Photon (photon.komoot.io) is free but fair-use only, with no uptime guarantee. Before launch, self-host Photon or switch to a paid geocoder (Mapbox, Google). Only `src/lib/geocode.ts` needs to change. Keep the "© OpenStreetMap contributors" credit wherever OSM data is shown.
- [ ] **Late-night windows across midnight** (e.g. 11pm–1am) can't be entered yet. Latest must be after earliest on the same day. Decide whether to support it.
- [ ] **Meeting spots (campus and destinations):** pins in `prisma/schools.ts` are approximate and none are checked. The four campus shuttle stops use the pins from Student Services' "SSS Shuttles Stop Map"; the downtown Palo Alto and 4th & King spots come from guides and driver forums, so check those first. For each spot in `/admin/spots`: stand there, open **both** Uber and Lyft, set the pickup pin, and confirm it lands on the listed street with no "pickups not allowed" message. Fix the pin if an app moves it, then tap **Mark checked today**. Re-check every 6 months (construction, event closures).
- [ ] **Airports:** Uber/Lyft only pick up in signed rideshare zones. The default note tells riders to meet at baggage claim and walk to the zone together before booking. Check SFO's and SJC's current zone locations and add them to the note if you want.
- [ ] **Airport terminals:** confirm the terminal list for each airport (SFO, SJC) is current. Edit in `prisma/schools.ts` and re-seed.
- [ ] **Two people requesting the same unpooled trip at the same moment** could create two pools around it. Rare at MVP scale; fix with a unique constraint or a database lock before heavy use.
- [ ] **Private fields and React dev mode:** in `npm run dev`, React embeds server component props in the page for debugging, so private trip fields appear in the page source during development. Production builds don't do this (checked for Milestone 3). Never pass private fields (`placeAddress`, `flightNumber`, `campusSpot*`, `riderGender`, the user's `emergencyName`/`emergencyPhone`, `shareToken`) to a `"use client"` component.
- [ ] **Deep links on real phones:** test the Uber, Lyft, Venmo and Cash App links on iPhone and Android, with the apps installed and without. The formats can change without notice; the code is in `src/lib/payments.ts`. Uber/Lyft may ask for a registered client ID for attribution.
- [ ] **Split Fare availability:** Uber's Split Fare isn't offered for every ride type or region and can change. If riders book Lyft or Split Fare isn't available, use "pay me back".
- [ ] **⚖️ Money disputes.** The app only records what riders say ("I paid", "Didn't pay"). Decide how admins handle disputes, and say in the Terms that OffCampus isn't responsible for payments between students.
- [ ] **Phone numbers and payment handles** are stored (phone on the user, handles on the pool). Mention them in the privacy policy, and delete pool payment handles some time after the ride.
- [ ] **Chat** polls every 4 seconds. Fine for an MVP; switch to a realtime service (e.g. Pusher, Ably, Supabase Realtime) if the database load gets high.
## Safety and moderation (Milestone 5)
- [ ] **Who handles reports at launch?** Decide who reads `/admin/reports`, how fast (aim for same day for safety reports), and what happens on weekends and breaks. Moderators still don't get an email when a report comes in, so someone must check the page (or add a moderator alert before launch).
- [ ] **⚖️ Moderator process.** Write down when to suspend or ban, how long suspensions last, how a student appeals, and when to involve campus police or Title IX. Keep notes on each closed report.
- [ ] **School safety contacts.** The app only shows 911. Add each school's campus police and safe-ride numbers as per-school settings (in `prisma/schools.ts`) after confirming them with the school.
- [ ] **No-show abuse.** A rider could falsely mark someone "didn't show up" (−20). Check-ins block it, and every no-show creates a report, but watch for patterns and undo false ones.
- [ ] **Late-cancel fairness.** Emergencies happen. Decide whether moderators undo late-cancel penalties on request, and say so in the guidelines.
- [ ] **Share links** work for anyone who has the link until 12 hours after the ride. They show first names, the pickup spot and time. Mention this in the privacy policy.
- [ ] **⚖️ Same-gender option and gender data.** Gender is optional and only used for this filter. Confirm the wording is inclusive and the feature is legally fine, and mention it in the privacy policy.
- [ ] **Emergency contacts** are stored on the user. Mention them in the privacy policy and delete them when an account is deleted.
- [ ] **Late-night check-ins:** a rider who doesn't tap "I arrived" gets a reminder an hour after departure, but nobody else is told. Decide whether a missed check-in should alert the emergency contact or a moderator.

## Notifications, growth and analytics (Milestone 6)
- [ ] **Scheduler for reminders.** Vercel's free plan only allows a daily cron. The 2-hour reminder needs `/api/cron` every ~10 minutes: use Vercel Pro, or a free service like cron-job.org with `Authorization: Bearer <CRON_SECRET>`. Set `CRON_SECRET` in Vercel. (The app also runs jobs when people use it, but a quiet night at 5am won't trigger reminders.)
- [ ] **Email volume and deliverability.** Every notification is also an email (unless turned off). Check Resend's plan limits, set up SPF/DKIM for the sending domain, and consider a daily digest if students find it noisy.
- [ ] **⚖️ Email consent.** Ride emails are on by default with an off switch in the profile and a link in every email. Confirm this is enough under CAN-SPAM and your privacy policy.
- [ ] **Push keys.** Generate production VAPID keys (`npx web-push generate-vapid-keys`), set `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and a real `VAPID_SUBJECT` (mailto: address you read). Never reuse the local keys. Changing keys later breaks existing subscriptions.
- [ ] **Push on real phones.** Test on Android Chrome and on iPhone (installed to the home screen, iOS 16.4+).
- [ ] **Set `APP_URL`** to the real domain so links in emails work.
- [ ] **Invite landing page is public.** It shows ride totals per hotspot for the next 2 weeks (no names or times) and the inviter's first name for personal links. Confirm you're OK with that before printing QR codes.
- [ ] **Suggested hotspots** appear automatically after 5 different students pick a place. Check `/admin/hotspots` weekly at launch: rename or hide anything odd (e.g. a private venue). Street addresses are never promoted.
- [ ] **Dashboard numbers are estimates.** "Average saved" uses the booked fare when the booker typed one in, otherwise the middle of the estimate, and assumes each rider would have paid the whole fare alone.
- [ ] **Sample history** from `npm run db:seed` only exists in development (the seed skips sample data in production).

## Meet-then-book and paying
- [ ] **Uber Split Fare limits:** it splits the fare **equally** among everyone who accepts (it doesn't know a rider brought a friend), tips aren't split, and it isn't available in every region. Invitees must accept before the trip ends or the booker pays their share. Tell riders this in the guidelines.
- [ ] **Lyft has no in-app split** right now. Lyft riders pay the booker back (e.g. Venmo). Re-check Lyft's help pages before launch in case that changes.
- [ ] **Unpaid / no-show notes are moderator-only.** Others see only counts on a rider's track record. Review the 2-in-90-days auto-flag in `/admin/reports` weekly at launch.

## Data
- [ ] Back up the production database (Neon/Supabase have point-in-time restore on paid plans).
