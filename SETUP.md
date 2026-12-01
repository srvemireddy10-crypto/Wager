# WAGER — Phase 2 setup (Supabase + Google sign-in)

WAGER's backend is a Supabase project: Postgres (data + all trusted game logic), Auth (Google OAuth), Realtime (opponent presence) and Storage (profile pictures). The frontend stays a static site.

You need: a Supabase account, a Google Cloud account, and Node.js (only for the local dev server).

---

## 1. Create the Supabase project

1. Go to https://supabase.com/dashboard → **New project**. Pick a region close to your players.
2. When it's ready, open **Project Settings → API** and note:
   - **Project URL** — `https://<project-ref>.supabase.co`
   - **anon public key**
   - (Do **not** copy the `service_role` key anywhere in this project. WAGER never needs it in the browser.)

## 2. Create the database

Open **SQL Editor → New query**, then paste and run each file **in order**:

1. `supabase/migrations/0001_wager_core.sql` — tables, indexes, constraints, seed data, new-user trigger
2. `supabase/migrations/0002_wager_games.sql` — server-side content generation and scoring
3. `supabase/migrations/0003_wager_api.sql` — match lifecycle, matchmaking, challenges, read APIs, Row Level Security, privileges, avatar storage bucket
4. `supabase/migrations/0004_wager_content.sql` — content banks (typing sentences, trivia, countries, elements, word lists), per-player content history, the Logic and Knowledge games
5. `supabase/migrations/0005_wager_variety.sql` — level-aware generators for all seven games, anti-repetition, quiz scoring
6. `supabase/migrations/0006_wager_reliability.sql` — public player numbers (#00042), player search, full points history, match-history filter/paging fixes
7. `supabase/migrations/0007_wager_matchmaking.sql` — realtime match push, early forfeits, queue counts, client error log, indexes, and the `wager-sweep` pg_cron job (enable the pg_cron extension first)

Each should finish with "Success. No rows returned". Supabase may warn that the script contains "destructive operations" — those are `drop … if exists` statements that replace older function versions; confirm to run.

*(If you use the Supabase CLI instead: `supabase link --project-ref <ref>` then `supabase db push`.)*

**Optional but recommended:** enable the `pg_cron` extension (Database → Extensions) and run:

```sql
select cron.schedule('wager-sweep', '* * * * *', $$select wager_private.sweep()$$);
```

This closes overdue matches and expires stale challenges every minute. Without it, the same cleanup still happens lazily whenever players load matches, the dashboard, the queue or challenges.

## 3. Google Cloud OAuth credentials

1. Go to https://console.cloud.google.com → create (or pick) a project.
2. **APIs & Services → OAuth consent screen**
   - User type: **External**
   - App name: `WAGER`, support email, developer email
   - Scopes: the defaults (`openid`, `email`, `profile`) are all WAGER needs
   - While the app is in *Testing*, add every Google account you'll test with under **Test users** (or publish the app)
3. **APIs & Services → Credentials → Create credentials → OAuth client ID**
   - Application type: **Web application**
   - **Authorized JavaScript origins**
     - `http://localhost:5173`
     - your production origin, e.g. `https://wager.example.com`
   - **Authorized redirect URIs** — exactly this (from Supabase, not your site):
     - `https://<project-ref>.supabase.co/auth/v1/callback`
4. Copy the **Client ID** and **Client secret**.

## 4. Enable Google in Supabase Auth

1. Supabase → **Authentication → Sign In / Providers → Google** → enable.
2. Paste the Google **Client ID** and **Client secret**. Save.
3. Supabase → **Authentication → URL Configuration**
   - **Site URL:** `http://localhost:5173` (change to your production URL when you deploy)
   - **Redirect URLs** (add each):
     - `http://localhost:5173/**`
     - `https://wager.example.com/**` (production)

Supabase links identities by verified email, and each Google account maps to exactly one `auth.users` row → one WAGER profile (`public.users.id` is that same id), so duplicate accounts aren't possible.

## 5. Configure the frontend

```bash
cp js/config.example.js js/config.js
```

Edit `js/config.js`:

```js
window.WAGER_CONFIG = {
  supabaseUrl: 'https://<project-ref>.supabase.co',
  supabaseAnonKey: '<anon public key>',
};
```

`js/config.js` is git-ignored. The anon key is safe to ship to browsers — it can only do what Row Level Security and the granted functions allow.

### Environment / configuration values

| Name | Where it goes | Secret? |
| --- | --- | --- |
| `supabaseUrl` | `js/config.js` | No |
| `supabaseAnonKey` | `js/config.js` | No (public by design) |
| Google OAuth Client ID | Supabase → Auth → Google | No |
| Google OAuth Client secret | Supabase → Auth → Google only | **Yes** — never in this repo |
| Supabase `service_role` key | Not used | **Yes** — never in this repo |

## 6. Run it

```bash
node server.js
```

Open http://localhost:5173 → **Sign in with Google**. On first sign-in a database trigger creates your WAGER profile (Google name + photo, 10,000 virtual points) and you'll be asked to confirm a username and optional country.

## 7. Test with two separate accounts

Real matchmaking only pairs two different signed-in users, so you need two Google accounts (both listed as *Test users* on the consent screen while in testing mode) and two separate browser sessions:

- Window A: your normal browser profile
- Window B: an **incognito/private** window, or a different browser

Then:

1. **Profiles:** sign in as account A in window A and account B in window B. Each gets an onboarding prompt. Set different countries.
2. **Practice:** in A, open *All Games → Mental Math → Start practice*. Finish the run; the score shown comes from the server. Check *My Profile* — runs and personal best updated.
3. **Real-time ranked match:**
   - A: *Quick Match* → pick **Reaction Test** → *Find match* (you'll see "1 player searching").
   - B: *Quick Match* → **Reaction Test** → *Find match*.
   - Both windows jump to the same match, count down together and get the same wait schedule. Each sees the other's connection status and live progress.
   - Finish both. Each window shows the verified result and rating change. Try closing B mid-game: A sees "Disconnected", and if B doesn't come back before the deadline, A wins by forfeit.
4. **Challenge marketplace:**
   - A: *Challenges → Create* → Pattern Recognition, entry 250 → *Publish*. A's points drop by 250 (escrow).
   - B: *Challenges → Open challenges* → *Accept* → play.
   - A: *My challenges* → "Your turn" → play. The winner receives the 500-point pot; check both balances and notifications.
   - Try accepting the same challenge from a third account — it's rejected (already matched).
5. **Leaderboards:** *Leaderboards* → Global / per-game, All-time / Weekly / Monthly, and filter by country.
6. **Home dashboard:** online players, live and recent matches, popular games and top players now reflect the activity above.

## Security model (what protects what)

- **Row Level Security** is enabled on every table. Clients can read public data and update only their own `username`, `avatar_url`, `avatar_hue`, `country` and `onboarded` — never ratings, stats, points, scores or match rows (enforced by column-level grants + RLS).
- **Private schema** `wager_private` (match answers, attempt state, matchmaking queue, rate limits) is not reachable through the API.
- **All game logic runs in `SECURITY DEFINER` functions**: content is generated server-side, answers are never sent to the browser, each answer is judged and timed by the server, final scores are computed server-side, and results are applied once inside a row lock (duplicate submissions are idempotent).
- **Rate limits** per user on queueing, practice starts, answers, finishes, challenge creation and acceptance.
- **Concurrency:** challenge acceptance uses `SELECT … FOR UPDATE` (only one acceptor can win); matchmaking is serialized per game with an advisory lock.
- **Storage:** avatars upload to the `avatars` bucket only under a folder named after the uploader's user id, 2 MB max, images only.

## Known limitations (honest list)

- **Reaction Test timing** is measured in the browser, because network latency would make server timing unfair. The server issues the schedule and rejects anything faster than human limits or inconsistent with its own clock, but a determined cheater with a modified client could still submit fast-but-plausible times. Fully trusted reaction timing would need a dedicated low-latency game server.
- **Memory Master** has to show the sequence to the player, so a bot that reads the screen could replay it. The server rejects replies that arrive faster than the sequence could be watched.
- **Realtime channels** carry only cosmetic data (presence, progress). They're public channels, so another signed-in user who knows the match id could listen in. Results never depend on them. For private channels, enable Realtime authorization in Supabase and set `private: true`.
- **Matchmaking** polls every 1.5 s rather than pushing over Realtime. That's simple and robust, but adds up to 1.5 s before the waiting player is moved into the match.
- **Tournaments** are not implemented in this phase (the page says so). Weekly and monthly leaderboards are live.
- The other seven catalog games are marked "coming soon".
