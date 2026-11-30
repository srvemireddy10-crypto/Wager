# WAGER — Skill-Based Competition Platform

Real accounts, a persistent database and real-time player-vs-player matches across five skill games. Competition uses **non-transferable virtual points with no monetary value**.

- **Frontend:** static HTML/CSS/vanilla JS (no build step), served by `server.js`
- **Backend:** Supabase — Postgres + Row Level Security, Google OAuth, Realtime presence, Storage
- **Trusted logic:** Postgres `SECURITY DEFINER` functions generate content, judge answers, compute scores and apply results

**First-time setup:** see [SETUP.md](SETUP.md). It covers Supabase, Google Cloud OAuth, configuration and testing with two accounts.

```bash
cp js/config.example.js js/config.js   # add your Supabase URL + anon key
node server.js                          # http://localhost:5173
```

## Features

| Area | What's real |
| --- | --- |
| Accounts | Google sign-in via Supabase Auth, persistent sessions, profile created on first login (Google name + photo), editable username / picture upload / country, protected routes |
| Games | Reaction Test, Memory Master, Mental Math, Typing Race, Pattern Recognition, Logic Puzzles, Knowledge Quiz — practice and PvP, server-generated content, server-side scoring |
| Variety | Fresh content every round from banks + procedural generators; per-player history (`content_seen`) holds back what you've already seen; levels 1–5 from rating and recent scores; ranked opponents always get identical content |
| Multiplayer | Matchmaking queue (closest rating), synchronized start, identical content for both players, live opponent presence/progress, disconnect → forfeit at deadline, verified results applied once |
| Challenges | Create (game, title, description, difficulty, entry, expiry, public/private link), browse, accept once (race-safe), cancel with refund, active + completed views, escrowed virtual-point pots |
| Stats | Overall and per-game Elo, W/L/D, win %, runs, average and best score, streaks, XP/levels, achievements, match history |
| Leaderboards | Global, per game, weekly, monthly, country filter — real players only |
| Dashboard | Online players, live matches, recently completed matches, most played games, top players, open challenges, with empty states when quiet |

## Project layout

```
index.html                     entry point (loads supabase-js from CDN + js/config.js)
css/styles.css                 design system
js/core.js                     utilities, icons, toasts, modals, sound
js/data.js                     static game catalog + artwork
js/store.js                    per-device preferences (sound)
js/api.js                      Supabase client, auth, RPC helpers, realtime presence, avatar upload
js/games.js                    the five game clients (render server content, report inputs)
js/pages.js                    home, library, leaderboards, profiles, history, gates
js/play.js                     practice, PvP match screen, quick match, challenges
js/app.js                      shell, router + auth guards, top bar, profile editor, onboarding
js/config.example.js           template for js/config.js (git-ignored)
supabase/migrations/*.sql      schema, game logic, API, RLS — run in order
server.js                      zero-dependency static dev server
```

## Database tables

`users` · `games` · `matches` · `match_attempts` · `player_stats` · `challenges` · `achievements` · `notifications` · `point_transactions`, plus private tables in `wager_private` (`match_secrets`, `attempt_state`, `matchmaking_queue`, `rate_limits`, `content_seen`, and the content banks `typing_passages`, `typing_sentences`, `trivia`, `geo`, `elements`, `word_bank`).

## Content variety

| Game | Where content comes from | Variety per round |
| --- | --- | --- |
| Reaction | Generated | Classic / color hunt / shape hunt; per-round targets, 0–3 decoys, random timing |
| Memory | Generated | Digits, letters, colors, symbols, 3×3 or 4×4 spatial grid; shuffled layouts; new sequences |
| Math | Generated | 7 difficulty tiers: arithmetic, ×/÷, percentages, fractions, powers, roots, missing numbers, multi-step |
| Typing | 110 sentences + 10 passages + generated stories + word drills | Mode varies; recently typed sentences held back |
| Pattern | Generated | 12 families incl. letters, sizes, rotation+color, primes, interleaved sequences, odd-one-out |
| Logic | Generated | 11 families: ordering, calendar, directions, syllogisms, positions, clocks, codes, balances, odd word, number chains, rates |
| Knowledge | 215 hand-written questions + countries/capitals/continents + chemical elements (~710 questions) | Max 3 per category; unseen questions first |

## Still to build

Tournaments, the seven "coming soon" games, private Realtime channels, push-based matchmaking, and a dedicated game server if Reaction Test timing must be fully server-authoritative. See *Known limitations* in [SETUP.md](SETUP.md).
