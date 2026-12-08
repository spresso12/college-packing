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
- [ ] **Place search provider.** Photon (photon.komoot.io) is free but fair-use only, with no uptime guarantee. Before launch, self-host Photon or switch to a paid geocoder (Mapbox, Google). Only `src/lib/geocode.ts` needs to change. Keep the "© OpenStreetMap contributors" credit wherever OSM data is shown.
- [ ] **Late-night windows across midnight** (e.g. 11pm–1am) can't be entered yet. Latest must be after earliest on the same day. Decide whether to support it.
- [ ] **Campus pickup spots:** the coordinates in `prisma/schools.ts` are approximate. Check each one on a map and confirm a car can legally pull over there. There's no admin page to edit campus spots yet (edit the file and re-seed).
- [ ] **Airport terminals:** confirm the terminal list for each airport (SFO, SJC) is current. Edit in `prisma/schools.ts` and re-seed.
- [ ] **Two people requesting the same unpooled trip at the same moment** could create two pools around it. Rare at MVP scale; fix with a unique constraint or a database lock before heavy use.
- [ ] **Private fields and React dev mode:** in `npm run dev`, React embeds server component props in the page for debugging, so private trip fields appear in the page source during development. Production builds don't do this (checked for Milestone 3). Never pass private fields (`placeAddress`, `flightNumber`, `campusSpot*`) to a `"use client"` component.
- [ ] **Deep links on real phones:** test the Uber, Lyft, Venmo and Cash App links on iPhone and Android, with the apps installed and without. The formats can change without notice; the code is in `src/lib/payments.ts`. Uber/Lyft may ask for a registered client ID for attribution.
- [ ] **Split Fare availability:** Uber's Split Fare isn't offered for every ride type or region and can change. If riders book Lyft or Split Fare isn't available, use "pay me back".
- [ ] **⚖️ Money disputes.** The app only records what riders say ("I paid", "Didn't pay"). Decide how admins handle disputes, and say in the Terms that OffCampus isn't responsible for payments between students.
- [ ] **Phone numbers and payment handles** are stored (phone on the user, handles on the pool). Mention them in the privacy policy, and delete pool payment handles some time after the ride.
- [ ] **Chat** polls every 4 seconds. Fine for an MVP; switch to a realtime service (e.g. Pusher, Ably, Supabase Realtime) if the database load gets high.
- [ ] Back up the production database (Neon/Supabase have point-in-time restore on paid plans).
