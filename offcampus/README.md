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
With `AUTH_RESEND_KEY` left empty, no email is sent. The sign-in link is **printed in the terminal**
running `npm run dev`. Copy it into your browser.

## What's built so far
| Milestone | Pages |
|---|---|
| 1. Auth + schools | `/signin`, `/profile`, `/admin/hotspots`, `/terms`, `/privacy`, `/guidelines` |
| 2. Trips + ride board | `/board` (filters, break mode), `/trips/new` (hotspots + place search), `/trips`, `/trips/[id]`, `/admin` |
| 3. Matching + pools | Suggested matches on `/trips/[id]`, "Open pools" + "Fits your trip" on `/board`, `/pools/[id]` (request, approve, leave, pickup plan), "My pools" on `/trips` |
| 4. Chat + deep links | On `/pools/[id]`: group chat, booker, confirm your share, Uber/Lyft "Book it" links, Uber Split Fare or Venmo/Cash App/Zelle payback, paid / didn't-pay tracking |
| 5. Reliability + safety | Late-cancel and no-show penalties, "would ride again" ratings, check-ins and share link on `/pools/[id]`, `/share/[token]`, `/report`, blocking, same-gender rides, emergency contact on `/profile`, `/admin/reports`, rate limits |

Key logic lives in small tested files in `src/lib/`: `time.ts` (local time ↔ UTC), `geo.ts`
(distances), `vehicle.ts` (who and what fits in one car), `trip-rules.ts` (valid departure windows),
`geocode.ts` (place search), `matching.ts` (who can share a car), `cost.ts` (per-person estimate),
`pickup.ts` (pickup spot choices and times), `pools.ts` (keeping a pool up to date),
`reliability.ts` (cancel rules and score changes), `rides.ts` (finishing rides, ratings, share links),
`rate-limit.ts` (limits on sign-in emails and reports).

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
opens a page (`src/lib/rides.ts`). Pools with 2+ riders become *completed* (everyone gets +2 and can
rate each other 👍/👎 for 14 days). Pools with one rider are cancelled. Milestone 6 moves this to a
scheduled job.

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
