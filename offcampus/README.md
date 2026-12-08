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

Key logic lives in small tested files in `src/lib/`: `time.ts` (local time ↔ UTC), `geo.ts`
(distances), `vehicle.ts` (who and what fits in one car), `trip-rules.ts` (valid departure windows),
`geocode.ts` (place search), `matching.ts` (who can share a car), `cost.ts` (per-person estimate),
`pickup.ts` (pickup spot choices and times), `pools.ts` (keeping a pool up to date).

**Privacy:** the airport terminal is public. The campus pickup/drop-off spot and the pool's pickup plan
are only shown to the trip owner and approved members of the same pool.

## Coming in Milestone 4: "Book it" + Split Fare
OffCampus never handles money. One rider (the booker) books the Uber and uses Uber's own
**Split Fare**, which charges everyone's card equally. Uber has no public API for this, so
OffCampus can't start the split or see who accepted it. Instead it makes skipping out hard:
1. **Commit before booking.** Each rider taps "I'll accept the split ($X–$Y)". "Book it" unlocks
   only when every rider has committed.
2. **Book with a deep link.** The booker opens Uber with the pickup and destination filled in,
   then sends Split Fare invites. Riders share their phone number with this pool only (opt-in),
   so the booker can find them in Uber.
3. **Confirm the split.** Each rider taps "I accepted in Uber". The booker sees who hasn't.
4. **Consequences.** If someone never accepts, the booker can flag it after the ride. That lowers
   the rider's reliability score (Milestone 5) and shows up for admins.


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
