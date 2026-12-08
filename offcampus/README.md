# OffCampus

Ride-sharing coordination for verified college students. Students post planned trips, get matched with
classmates going the same way at the same time, and split an Uber/Lyft. Launch school: Stanford.

OffCampus only **coordinates**. It doesn't book rides, process payments, or provide transportation.

## Tech
- **Next.js 15** (App Router, TypeScript) + **Tailwind CSS v4**
- **Postgres** (Neon or Supabase) via **Prisma**
- **Auth.js** passwordless email sign-in, emails sent with **Resend**
- **Vitest** for unit tests

## Project layout
```
prisma/
  schema.prisma     ← every database table, with comments
  schools.ts        ← school + hotspot config (add a college here)
  seed.ts           ← loads schools.ts + fake sample students
src/
  auth.ts           ← sign-in setup (school-domain check lives here)
  lib/              ← shared logic. *.test.ts files are unit tests
  app/              ← pages. Each folder = a URL (app/profile → /profile)
  components/       ← UI pieces used by several pages
LAUNCH_CHECKLIST.md ← things to review before going public
```

## First-time setup
1. **Install Node.js LTS.** On this Mac it's installed with nvm (in `~/.nvm`). Open a new terminal and
   `node -v` should print v26 or newer.
2. **Install packages** (from this `offcampus` folder):
   ```bash
   npm install
   ```
3. **Create a free database** at neon.tech (or supabase.com). Copy the connection string.
4. **Create your `.env` file:**
   ```bash
   cp .env.example .env
   ```
   Open `.env` and fill in:
   - `DATABASE_URL` and `DIRECT_URL`: your connection string (the same one in both is fine)
   - `AUTH_SECRET`: paste the output of `openssl rand -base64 32`
   - `ADMIN_EMAILS`: your own @stanford.edu address
5. **Create the tables and load sample data:**
   ```bash
   npx prisma migrate dev --name init
   ```
   ```bash
   npm run db:seed
   ```
6. **Start the app:**
   ```bash
   npm run dev
   ```
   Open http://localhost:3000.

## The temporary local database
Right now `.env` points at **Prisma's local dev database** (no account needed), not Neon. It runs in
the background on port 51214. After restarting your Mac, start it again with:
```bash
npx prisma dev --name offcampus --db-port 51214 --detach
```
The `pgbouncer=true` at the end of `DATABASE_URL` is needed for this local database only.

**Switching to Neon:** paste Neon's pooled connection string into `DATABASE_URL` and its direct
(non-pooled) string into `DIRECT_URL`, then run `npx prisma migrate deploy` and `npm run db:seed`.

## Signing in during development
With `AUTH_RESEND_KEY` left empty, no email is sent. The sign-in link **and an 8-character code** are
**printed in the terminal** running `npm run dev`. Open the link, or type the code on the *Check your
email* page. (The code is how people sign in inside the iPhone app, where email links open Safari.)

### Test inbox: pretend to be any student
Add `TEST_INBOX=1` to `.env`. Then no email is sent at all, and every email (sign-in codes, ride
notifications) shows at **http://localhost:3000/test-inbox**. Sign in with any made-up address like
`maya.test@stanford.edu`, copy the code from the test inbox, and you're a new student. Use a private
window for a second student at the same time. It only works on your laptop: the live site ignores it.

## The iPhone app
`ios/` is the App Store app (Capacitor, showing the live website). See **[IOS_APP_STORE.md](IOS_APP_STORE.md)**
for testing it in the Simulator and publishing it.

## What's built so far
| Milestone | Pages |
|---|---|
| 1. Auth + schools | `/signin`, `/profile`, `/admin/hotspots`, `/terms`, `/privacy`, `/guidelines` |
| 2. Trips + ride board | `/board` (filters, break mode), `/trips/new` (hotspots + place search), `/trips`, `/trips/[id]`, `/admin` |
| 3. Matching + pools | Suggested matches on `/trips/[id]`, "Open pools" + "Fits your trip" on `/board`, `/pools/[id]` (request, approve, leave, pickup plan), "My pools" on `/trips` |
| 4. Chat + deep links | On `/pools/[id]`: group chat, booker, confirm your share, Uber/Lyft "Book it" links, Uber Split Fare or Venmo/Cash App/Zelle payback, paid / didn't-pay tracking |
| 6. Notifications + growth + analytics | 🔔 `/notifications` (in-app, email, web push), 2-hour ride reminders, `/alerts` (ride alerts / waitlist), `/invite` (link + QR code), `/join/[code]`, welcome card on `/board`, `/admin/analytics`, `/admin/invites`, suggested hotspots, `/api/cron` |
| 5. Reliability + safety | Late-cancel and no-show penalties, "would ride again" ratings, check-ins and share link on `/pools/[id]`, `/share/[token]`, `/report`, blocking, same-gender rides, emergency contact on `/profile`, `/admin/reports`, rate limits |

Key logic lives in small tested files in `src/lib/`: `time.ts` (local time ↔ UTC), `geo.ts`
(distances), `vehicle.ts` (who and what fits in one car), `trip-rules.ts` (valid departure windows),
`geocode.ts` (place search), `matching.ts` (who can share a car), `cost.ts` (per-person estimate),
`pickup.ts` (pickup spot choices and times), `pools.ts` (keeping a pool up to date),
`reliability.ts` (cancel rules and score changes), `rides.ts` (finishing rides, ratings, share links),
`rate-limit.ts` (limits on sign-in emails and reports), `clustering.ts` (grouping typed-in destinations),
`analytics.ts` (dashboard math), `notify.ts` (sending notifications), `jobs.ts` (scheduled jobs).

**Privacy:** the airport terminal is public. The campus pickup/drop-off spot and the pool's pickup plan
are only shown to the trip owner and approved members of the same pool.

## Booking and paying (Milestone 4)
OffCampus never handles money. On the pool page, members see a **Booking & paying** section:
1. **Who books.** The organizer books by default and can hand it to another rider.
2. **How we split.** The booker picks one:
   - **Uber Split Fare** (default). The booker adds everyone in Uber and Uber charges each rider's
     card. Riders type their phone number and tick "share with the booker" (this pool only; other
     riders never see it). Uber has no public API for Split Fare, so the booker adds people by hand.
   - **Pay me back.** The booker pays and riders pay them back. The booker adds a Venmo username,
     Cash App $cashtag and/or Zelle email or phone. Only the pool sees these.
3. **Everyone confirms their share** before booking. If riders join or leave, or the split method
   changes, everyone confirms again.
4. **Book it** unlocks for the booker once everyone has confirmed. It opens Uber (or Lyft) with
   pickup and drop-off filled in. Then the booker taps "I booked it" and enters the fare.
5. **Paying.** Riders tap "I accepted the Split Fare" or "I paid my share" (Venmo and Cash App
   buttons open with the exact amount). The booker taps "Got it", or "Didn't pay" once the ride has
   started. "Didn't pay" lowers the rider's reliability score by 15. It comes back if the booker
   later taps "Got it".

The **group chat** (members only) checks for new messages every 4 seconds and posts automatic
notes like "Priya joined the pool". The logic is in `src/lib/payments.ts` (fare split, phone and
handle checks, deep links) and `src/lib/chat.ts`.

## Reliability and safety (Milestone 5)
**Reliability score** (starts at 100, shown to possible matches):
| What happened | Change |
|---|---|
| Leave or cancel 3+ hours before the pool leaves (or nobody else had joined yet) | 0 |
| Leave or cancel less than 3 hours before | −10 |
| Marked "didn't show up" by a pool-mate | −20 |
| Marked "didn't pay" by the booker | −15 |
| Finish a ride | +2 |

"Leaves" means the agreed pickup time, or the start of the window if there isn't one yet. The rules
are in `src/lib/reliability.ts`. Moderators can undo any penalty from `/admin/reports`.

**Finishing rides.** 3 hours after a pool's window ends, it's marked finished the next time someone
opens a page or the scheduled jobs run (`src/lib/rides.ts`, `src/lib/jobs.ts`). Pools with 2+ riders
become *completed* (everyone gets +2 and can rate each other 👍/👎 for 14 days). Pools with one
rider are cancelled.

**Ride day** (on the pool page, members only):
- **Check-ins:** "I've been picked up" and "I arrived safely", from 1 hour before the window.
  Late-night and early-morning pools get a highlighted 🌙 safe-ride check-in.
- **Share link:** a private link a friend can open without an account. It shows the destination,
  pickup time and spot, riders' first names and check-ins, never phone numbers. It stops working
  12 hours after the ride, or when you tap "Stop sharing". If you add an **emergency contact** in
  your profile, one tap texts them the link.
- **Didn't show up:** after the window starts, a rider can mark someone who never checked in.

**Same-gender rides.** If you set your gender in your profile, you can tick "Same-gender riders only"
when posting a trip. You'll only be matched with, and only shown to, riders of the same gender.

**Report and block.** "Report or block" is next to every rider and chat message. Safety and harassment
reports flag the account for a moderator. Blocking hides both people from each other and takes
you out of any pool you share, without a penalty. Unblock from your profile.

**Moderator queue:** `/admin/reports` (admins only) lists open reports (safety first), flagged
accounts (Mark OK / Suspend / Ban; suspending signs them out) and recent penalties with Undo.

**Rate limits:** 5 sign-in emails per address and 20 per network per hour, 10 reports per day,
15 chat messages per minute.

## Notifications, growth and analytics (Milestone 6)
**Notifications.** Every notification shows on the 🔔 page and is also emailed (students can turn
emails off in their profile) and pushed to devices where push is on. Students get one when:
- a new trip matches theirs, or matches a ride alert they set
- someone asks to join their pool, or they're approved or declined
- someone joins or leaves their pool, the pickup is set, or the ride is booked
- their ride leaves in 2 hours, a late-night ride is over but they haven't checked in, or a finished
  ride is waiting for their rating

In development, emails are printed in the terminal like sign-in links. Use "Send me a test
notification" in the profile to try it.

**Push notifications** need two keys in `.env` (already generated for local use):
`npx web-push generate-vapid-keys`, then set `NEXT_PUBLIC_VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`.
On iPhone, push only works after adding OffCampus to the home screen (iOS 16.4+).

**Scheduled jobs** (`src/lib/jobs.ts`): reminders, check-in nudges, rating nudges, closing finished
rides and expiring old trips. They run:
- whenever someone uses the app (at most every 5 minutes), so they work locally with no setup,
- from `/api/cron` (protected by `CRON_SECRET`). `vercel.json` calls it once a day, which is all
  Vercel's free plan allows. For on-time reminders in production, also call it every 10 minutes
  from a free service like cron-job.org with the header `Authorization: Bearer <CRON_SECRET>`.
- from the "Run now" button on `/admin`.

**Ride alerts (waitlist):** "Tell me when someone posts a ride to SFO on Dec 12." Linked from the
board (with your filters) and My trips. Each alert fires once.

**Invites:** every student has a personal link and QR code at `/invite`. Admins make labeled
links for dorms and clubs at `/admin/invites` and see how many people opened each and signed up.
The landing page `/join/[code]` only shows totals ("6 rides to SFO"), never who is going. New
students land on the board with a welcome card showing the next airport rides.

**Suggested hotspots:** typed-in destinations within 500 m are grouped (`src/lib/clustering.ts`).
When 5 different students have gone to the same place, it becomes a shortcut for everyone. Street
addresses never do. Admins can rename or hide them on `/admin/hotspots`.

**Dashboard** (`/admin/analytics`): trips posted, match rate, completed rides, average saved per
rider, no-shows, ride alerts, new students, busiest departure times and top destinations by week.
`npm run db:seed` adds 5 weeks of sample past rides so it isn't empty locally.

## Meet, then book: meeting spots and pay apps

OffCampus doesn't book rides. Riders **meet in person first**, then one of them calls a normal
Uber or Lyft. Before the car is called there's no license plate to look for, so the pool page
helps riders find each other.

- **Meeting spots** are landmarks on a real road, each with a "where exactly to stand" note
  and the street the car stops on.
  - On campus, the main four are the stops Stanford's break airport shuttles use: the
    Cro Mem turnaround, across from Ray's Grill, the Faculty Club (near Tresidder) and AOERC.
  - At destinations (for rides back), e.g. the Palo Alto Transit Center or Townsend St at
    4th & King. A custom place borrows any spot within 1 km.
  - Admins edit them at `/admin/spots` and mark each one checked after confirming Uber and
    Lyft can pick up there. The list lives in `prisma/schools.ts`.
- **The app picks the spot.** When riders join, OffCampus sets the pool's meeting spot to the one
  most riders chose (or the airport terminal most arrive at) and posts it to the chat. The
  organizer can change it. "Somewhere specific" requires a landmark **and** the street.
- **No phone numbers needed.** The meeting spot is pinned at the top of the pool chat, and on
  ride day there are one-tap messages ("I'm here. Where are you?", "Running 5 min late").
- **Find each other** (pool page): a **meet code** like "Gold Banjo" in the pool's color (tap
  *Hold up my screen* to fill the phone with it), big photos, a "how to find me" note, and an
  **I'm at the meeting spot** button that opens 1 hour before pickup. When the last rider
  checks in, the booker gets "Everyone's at the meeting spot: book the ride". After booking,
  the booker shares the car ("White Toyota Camry · 8ABC123") so everyone knows which car.
- **Pay apps** (Profile → How you can pay): Uber, Lyft, Venmo, Cash App, Zelle. Uber matters
  most: Uber Split Fare is the only option the app can see accepted, because the booker adds
  everyone in Uber and each rider taps Accept. When posting, students with Uber can tick
  **Only ride with people who'll split in the Uber app**; those trips only match other Uber
  riders and the pool is locked to Split Fare.
- **Pay before you get in:** after booking, riders accept Split Fare (or pay the booker) at the
  meeting spot, before the car arrives.
- **Track record:** every rider shows "3 rides · 0 no-shows · 1 unpaid". Reports of no-shows and
  unpaid shares can include a note that **only moderators** see. Someone with an unsettled unpaid
  share can't join new pools, and 2 offences in 90 days flags the account for a moderator.

**Try it:** set your pay apps on `/profile#pay`, post a trip and pick a meeting spot (its note
appears under the menu), then open a pool you're in within an hour of pickup and tap
**I'm at the meeting spot**.

## Useful commands
| Command | What it does |
|---|---|
| `npm run dev` | Run the app locally with live reload |
| `npm test` | Run the unit tests |
| `npm run typecheck` | Check TypeScript types |
| `npm run db:studio` | Browse/edit the database in your browser |
| `npm run db:seed` | Re-load schools & sample data (safe to repeat; sample trips move to start tomorrow) |
| `npm run build` | Production build. **Stop `npm run dev` first**: both use the `.next` folder |
| `npx prisma migrate dev --name <what-changed>` | Apply schema changes after editing `schema.prisma` |

**If `migrate dev` fails with P3006** (a known problem with the local Prisma dev database's shadow
database), create the migration by hand instead:
```bash
M=prisma/migrations/$(date +%Y%m%d%H%M%S)_what_changed && mkdir -p $M \
  && npx prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --script > $M/migration.sql \
  && npx prisma migrate deploy && npx prisma generate
```
Then restart `npm run dev` so it picks up the new Prisma client.

## Adding a new school
Add an entry to `SCHOOLS` in `prisma/schools.ts` (name, email domain, campus coordinates, hotspots with
airport terminals, and campus pickup spots), then
run `npm run db:seed`. Students with that email domain can sign up right away.

## Deploying to Vercel (later)
Import the repo in Vercel, set **Root Directory** to `offcampus`, add the same environment variables as
`.env` (plus a real `AUTH_RESEND_KEY` and `EMAIL_FROM`), and deploy. Run
`npx prisma migrate deploy` against the production database once.
