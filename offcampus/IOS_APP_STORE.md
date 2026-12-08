# OffCampus on the App Store

## Where you are now (December 2026)

| Step | Status |
|---|---|
| Website online (offcampusrides.com) | Done |
| iPhone project in `ios/`, icon, privacy manifest, location texts | Done |
| Review sign-in (`APP_REVIEW_EMAIL`, `APP_REVIEW_CODE` in Vercel) | Done |
| Xcode installed | Done. **Accept its license** (Part 2, step 3) |
| Support email: support@offcampusrides.com (forwards to your inbox through Forward Email, set in Vercel DNS) | Done |
| Try it in the Simulator | Next (Part 3) |
| Apple Developer Program ($99/year) | **You**: Part 4 |
| Ride notifications in the app (code done) | **You**: make the push key, Part 5b |
| Sign, upload, TestFlight, submit | Parts 5 to 8. Listing text is in `APP_STORE_LISTING.md` |

The iPhone app lives in `ios/`. It's a native shell (made with **Capacitor**) that shows the live
OffCampus website. Two things follow from that:

- **The website has to be online first.** The app has nothing to show until it is.
- Most updates need no App Store review. Deploy the website and the app shows the new version.
  You only upload a new build when you change something native: the icon, the name, `ios/`, or
  `capacitor.config.ts`.

Total cost: **$99/year** (Apple Developer Program). Hosting can start on free plans.

---

## Part 1 · Put the website online (about 1 hour)

1. **Database: [Neon](https://neon.tech)** (free). Create a project and copy two connection strings:
   the *pooled* one goes in `DATABASE_URL`, the *direct* one in `DIRECT_URL`.
2. **Email: [Resend](https://resend.com).** Add a domain you own and verify it with the DNS records
   Resend shows you, then create an API key. Without this, sign-in emails only reach your own address.
3. **Hosting: [Vercel](https://vercel.com).** Push this repo to GitHub, choose *Import Project*,
   and set **Root Directory** to `offcampus`. Add these environment variables:

   | Variable | Value |
   |---|---|
   | `DATABASE_URL`, `DIRECT_URL` | from Neon |
   | `AUTH_SECRET` | run `npx auth secret` and paste the value |
   | `AUTH_RESEND_KEY` | from Resend |
   | `EMAIL_FROM` | `OffCampus <rides@yourdomain.com>` |
   | `APP_URL` | `https://yourdomain.com` |
   | `ADMIN_EMAILS` | your Stanford email |
   | `SUPPORT_EMAIL` | where people can reach you, e.g. `support@yourdomain.com` (shown in Terms/Privacy) |
   | `CRON_SECRET` | any long random string |
   | `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | run `npx web-push generate-vapid-keys` |

4. Set up the production database once, from your laptop, with the Neon strings in `.env`:
   ```bash
   npx prisma migrate deploy
   ```
   ```bash
   npm run db:seed
   ```
5. In Vercel → Settings → Domains, add your domain. Open it on your phone and sign in.

Then go through `LAUNCH_CHECKLIST.md`, especially *walk to every meeting spot and check that Uber
and Lyft can set a pickup pin there*.

## Part 2 · Install Xcode (about 1 hour, mostly download time)

1. Install **Xcode** from the Mac App Store. It's free and about 15 GB.
2. Open it once and let it install its components.
3. In Terminal, accept Xcode's license (it asks for your Mac password). Until you do, `git` and
   other developer tools on this Mac stop working:
   ```bash
   sudo xcodebuild -license accept
   ```
4. Install the iPhone Simulator (about 8 GB):
   ```bash
   xcodebuild -downloadPlatform iOS
   ```

## Part 3 · Try the app in the iPhone Simulator (free, no Apple account needed)

With `npm run dev` running:
```bash
APP_URL=http://localhost:3000 npm run ios:sync
```
```bash
npm run ios:open
```
Xcode opens. At the top, pick a simulator such as **iPhone 16**, then press **▶︎ Run**.

The simulator can't receive email, so sign in by typing the **code** from your dev-server terminal on
the *Check your email* page.

When you're done testing, point the app back at the real site:
```bash
APP_URL=https://yourdomain.com npm run ios:sync
```

## Part 4 · Join the Apple Developer Program ($99/year)

Enroll at [developer.apple.com/programs](https://developer.apple.com/programs/enroll/).

- **As an individual:** fastest (often same day). The App Store shows your own name as the seller.
- **As an organization:** shows a company name, but needs an LLC and a free D-U-N-S number
  (this can take 1–2 weeks).

## Part 5 · Sign the app in Xcode

1. In Xcode → **Settings → Accounts**, add your Apple ID.
2. In the left sidebar, click **App**, then the **App** target, then **Signing & Capabilities**:
   - Tick **Automatically manage signing** and pick your **Team**.
   - **Bundle Identifier:** `app.offcampus.ios`. If Apple says it's taken, choose your own (e.g.
     `com.yourname.offcampus`) and put the same value in `appId` in `capacitor.config.ts`.
3. Under **General**: Version `1.0.0`, Build `1`. Each upload needs a higher Build number.

**On your own iPhone:** plug it in, choose it at the top of Xcode, and press ▶︎. The first time, the
iPhone asks you to turn on *Settings → Privacy & Security → Developer Mode*.

**Push Notifications** is already listed under Signing & Capabilities (from `App/App.entitlements`).
It only works with a paid Developer Program team. A free "Personal Team" shows an error about it.

## Part 5b · Turn on ride notifications in the app (10 minutes)

The app can already receive notifications ("Jordan sent a message", ride reminders). Our server just
needs a key to send them through Apple:

1. At [developer.apple.com/account/resources/authkeys/list](https://developer.apple.com/account/resources/authkeys/list),
   click **＋**, name it `OffCampus push`, tick **Apple Push Notifications service (APNs)**,
   then **Continue → Register → Download**. You get a file like `AuthKey_ABC123DEFG.p8`.
   You can only download it once, so keep it somewhere safe (not in this project folder).
2. In Vercel → the offcampus project → **Settings → Environment Variables**, add for Production:
   - `APNS_KEY_ID`: the 10 characters in the file name (`ABC123DEFG`)
   - `APNS_TEAM_ID`: your Team ID, shown at the top right of developer.apple.com/account
   - `APNS_PRIVATE_KEY`: open the .p8 file in TextEdit and paste all of it, including the
     `BEGIN` and `END` lines
3. Redeploy (or ask Claude to). In the app: tap your photo → **Notifications → Turn on**, then
   **Send me a test notification**.

One key works for both test builds from Xcode and the App Store version.

## Part 6 · Create the App Store listing

At [appstoreconnect.apple.com](https://appstoreconnect.apple.com) → **Apps → ＋ → New App**:

- **Name:** OffCampus (if it's taken, try *OffCampus: Student Rides*)
- **Bundle ID:** the one from Part 5
- **Category:** Travel (secondary: Social Networking)
- **Privacy Policy URL:** `https://yourdomain.com/privacy`
- **Support URL:** a page or email where people can reach you
- **Age rating:** answer the questionnaire honestly. There's chat with other users and the app is
  for students who are 18+, so mark it 18+.
- **Screenshots:** ready in `app-store/screenshots/` (6.9" iPhone, upload in number order).

**App Privacy** (Apple's "nutrition label"): copy the answers from `APP_STORE_LISTING.md`. They
include location, which Near me uses.

## Part 7 · Upload and test with TestFlight

1. In Xcode, set the run destination to **Any iOS Device (arm64)**.
2. **Product → Archive**. When it finishes, **Distribute App → App Store Connect → Upload**.
3. After about 15 minutes the build shows under **TestFlight** in App Store Connect.
4. Add yourself and friends as **testers**. They install the free **TestFlight** app and try OffCampus
   on their own phones. Fix what they find before submitting.

## Part 8 · Submit for review

1. **Turn on the review account.** Reviewers can't receive a Stanford email. In Vercel, add:
   ```
   APP_REVIEW_EMAIL = appreview@stanford.edu
   APP_REVIEW_CODE  = (a random code with 12+ letters and numbers)
   ```
   Redeploy, then sign in once yourself with that email and code to check it works.
2. In App Store Connect → your app → **App Review Information**:
   - Sign-in required: **yes**. Username: that email. Password: that code.
   - **Notes:** copy them from `APP_STORE_LISTING.md`. They explain sign-in, reporting, account
     deletion and why the app asks for "Always" location (airport alerts).
3. Choose the build, then press **Add for Review → Submit**. Reviews usually take 1–3 days.
4. Once it's approved, **remove** `APP_REVIEW_EMAIL` and `APP_REVIEW_CODE` from Vercel.

### Things Apple checks, and where OffCampus stands

| Apple rule | Status |
|---|---|
| Account deletion inside the app (5.1.1) | ✅ Profile → Delete my account |
| Report and block for user content and chat (1.2) | ✅ "Report" on each rider (with block), "Report" on chat messages, plus moderator tools at /admin |
| Privacy manifest | ✅ `ios/App/App/PrivacyInfo.xcprivacy` |
| Location only with a clear reason (5.1.1, 5.1.5) | ✅ Near me while looking; Always only for opt-in airport alerts |
| Privacy policy | ✅ `/privacy` |
| Demo account for reviewers (2.1) | ✅ the review account above |
| Sign-in works in the app (links open Safari) | ✅ type the code from the email |
| Notifications only after asking (4.5.4) | ✅ asked only when you tap Turn on; turn off any time |
| "Minimum functionality" for web-based apps (4.2) | ⚠️ the main risk, see below |

**About 4.2:** Apple sometimes rejects apps that are "just a website in a wrapper". OffCampus is
a real service with accounts, matching and chat, and it has native features the website can't do:
airport alerts with the app closed, and native ride notifications (once the key from Part 5b is
set). If it's rejected anyway, reply in App Store Connect pointing to those two features.

**Meanwhile, without the App Store:** students can already "install" OffCampus. In Safari, open your
site, tap **Share → Add to Home Screen**. It gets an icon and web push notifications, for free and
with no review.
