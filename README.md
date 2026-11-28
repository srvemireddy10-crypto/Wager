# WAGER — Skill-Based Gaming Platform (v1 prototype)

A dark, premium competitive gaming platform where players challenge each other in skill-based mini-games, enter tournaments and climb leaderboards.

**This version uses simulated competition points only.** There are no real-money deposits, wagers, withdrawals, payments or payouts.

## Run it

No build step, no dependencies.

```bash
node server.js
```

Then open http://localhost:5173. You can also open `index.html` directly in a browser.

## What's included

| Area | Details |
| --- | --- |
| Shell | Persistent sidebar (desktop), slide-out drawer + bottom tab bar (mobile), top bar with balance, daily bonus, notifications, settings and user menu, global search (`/` to focus) |
| Home | Hero, live activity ticker, global stats, featured games, most popular, top players, active challenges, weekly competitions, recently added |
| Game library | Search, six category filters, sort by popularity / recently added / players / difficulty / A–Z, difficulty filter, "playable now" toggle |
| Playable games | Reaction Test, Memory Master, Mental Math, Typing Race, Pattern Recognition — all with Easy / Medium / Hard |
| Match modes | Practice, ranked vs. a rating-matched opponent (stake escrow, Elo rating, XP), challenge, tournament attempt |
| Quick Match | Pick a game (or random) and a stake → matchmaking → straight into a ranked match |
| Challenges | Open marketplace (filter / sort / accept), create challenges (game, title, description, format, difficulty, entry, expiry, visibility), my challenges with cancel/refund. Formats: head-to-head, best of 3, open lobby, score target |
| Tournaments | Live / upcoming / completed, registration with entry, limited attempts (best score counts), standings, prize split, live countdowns |
| Leaderboards | Global rating plus per-game best scores; daily / weekly / all-time; podium; your row pinned |
| Profile & history | Level/XP, tier, rating, KPIs, score trend chart, per-game stats, achievements, wallet transactions, filterable match history |

Chess, Geography Challenge, Precision Challenge and a few library extras are listed as "coming soon".

## Structure

```
index.html          entry point
css/styles.css      design system + all component styles
js/core.js          utilities, icons, toasts, modals, sound
js/data.js          game catalog, procedural game art, simulated players, challenges, tournaments
js/store.js         player state persisted to localStorage
js/games.js         the five game engines
js/pages.js         home, library, leaderboards, profile, history, tournaments
js/play.js          match flow (lobby → countdown → rounds → results), quick match, challenges
js/app.js           shell, router, top bar, settings, onboarding
server.js           tiny static dev server
```

Player data lives in the browser's localStorage (`wager.state.v1`). Use **Settings → Reset account** to start over.

## Before real money (future work)

Real-money competition needs a backend and server-side authority for game results (anti-cheat), user accounts and KYC/age verification, licensed payment processing, and a legal review of skill-gaming rules for each jurisdiction. The current client-side scoring and simulated opponents are for prototyping only.
