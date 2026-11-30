-- =====================================================================
-- WAGER — Phase 2 core schema
-- Run once in the Supabase SQL editor (or `supabase db push`).
--
-- Design:
--   * All trusted game logic lives in SECURITY DEFINER functions.
--     Clients never write to stats/match tables directly.
--   * Challenge content (problems, sequences, passages, puzzles) is
--     generated server-side once per match, stored in a private schema,
--     and revealed to players step-by-step. Both players in a match get
--     the identical content.
--   * Scores are computed server-side from server-recorded answers and
--     server timestamps. Reaction times are the one value measured on the
--     client; they are plausibility-checked against the server clock.
--   * Virtual points only — no monetary value, not transferable.
-- =====================================================================

create schema if not exists wager_private;
revoke all on schema wager_private from public;

-- ---------------------------------------------------------------------
-- Tables (public — readable through PostgREST subject to RLS)
-- ---------------------------------------------------------------------

create table if not exists public.users (
  id              uuid primary key references auth.users (id) on delete cascade,
  username        text not null,
  email           text,
  avatar_url      text,
  avatar_hue      smallint not null default 95 check (avatar_hue between 0 and 359),
  country         text check (country ~ '^[A-Z]{2}$'),
  created_at      timestamptz not null default now(),
  last_active_at  timestamptz not null default now(),
  games_played    int not null default 0 check (games_played >= 0),
  wins            int not null default 0 check (wins >= 0),
  losses          int not null default 0 check (losses >= 0),
  draws           int not null default 0 check (draws >= 0),
  rating          int not null default 1200,
  xp              int not null default 0,
  current_streak  int not null default 0,
  best_streak     int not null default 0,
  points          int not null default 10000 check (points >= 0),
  last_bonus_at   timestamptz,
  onboarded       boolean not null default false,
  constraint users_username_format check (username ~ '^[A-Za-z0-9_.-]{3,18}$'),
  constraint users_avatar_url_format check (avatar_url is null or (avatar_url ~ '^https://' and length(avatar_url) <= 600))
);
create unique index if not exists users_username_lower_idx on public.users (lower(username));
create index if not exists users_rating_idx on public.users (rating desc) where games_played > 0;
create index if not exists users_last_active_idx on public.users (last_active_at desc);
create index if not exists users_country_idx on public.users (country) where country is not null;

create table if not exists public.games (
  id           text primary key check (id ~ '^[a-z0-9_]{2,24}$'),
  name         text not null,
  category     text not null check (category in ('Reflex','Memory','Mathematics','Strategy','Knowledge','Precision')),
  description  text not null,
  difficulty   smallint not null check (difficulty between 1 and 3),
  is_active    boolean not null default false,
  time_limit_s int not null default 120 check (time_limit_s between 10 and 900),
  sort_order   int not null default 0
);

create table if not exists public.challenges (
  id           uuid primary key default gen_random_uuid(),
  creator_id   uuid not null references public.users (id) on delete cascade,
  game_id      text not null references public.games (id),
  title        text not null check (char_length(title) between 3 and 48),
  description  text not null default '' check (char_length(description) <= 160),
  visibility   text not null default 'public' check (visibility in ('public','private')),
  difficulty   smallint not null default 2 check (difficulty between 1 and 3),
  stake        int not null default 0 check (stake between 0 and 2500),
  status       text not null default 'open' check (status in ('open','matched','completed','cancelled','expired')),
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null,
  opponent_id  uuid references public.users (id) on delete set null,
  accepted_at  timestamptz,
  match_id     uuid,
  constraint challenges_not_self check (opponent_id is null or opponent_id <> creator_id)
);
create index if not exists challenges_open_idx on public.challenges (created_at desc) where status = 'open';
create index if not exists challenges_creator_idx on public.challenges (creator_id, created_at desc);
create index if not exists challenges_opponent_idx on public.challenges (opponent_id, created_at desc);

create table if not exists public.matches (
  id                   uuid primary key default gen_random_uuid(),
  game_id              text not null references public.games (id),
  mode                 text not null check (mode in ('practice','ranked','challenge')),
  difficulty           smallint not null check (difficulty between 1 and 3),
  player1              uuid not null references public.users (id) on delete cascade,
  player2              uuid references public.users (id) on delete cascade,
  status               text not null default 'active' check (status in ('active','completed','abandoned','cancelled')),
  created_at           timestamptz not null default now(),
  start_at             timestamptz not null default now(),
  ends_at              timestamptz not null,
  ended_at             timestamptz,
  player1_score        int check (player1_score between 0 and 1000),
  player2_score        int check (player2_score between 0 and 1000),
  winner               uuid references public.users (id) on delete set null,
  result_reason        text,
  player1_rating_delta int,
  player2_rating_delta int,
  challenge_id         uuid references public.challenges (id) on delete set null,
  constraint matches_distinct_players check (player2 is null or player1 <> player2),
  constraint matches_practice_solo check ((mode = 'practice') = (player2 is null))
);
create index if not exists matches_p1_idx on public.matches (player1, created_at desc);
create index if not exists matches_p2_idx on public.matches (player2, created_at desc);
create index if not exists matches_active_idx on public.matches (ends_at) where status = 'active';
create index if not exists matches_completed_idx on public.matches (ended_at desc) where status = 'completed';
create index if not exists matches_game_idx on public.matches (game_id, created_at desc);

alter table public.challenges drop constraint if exists challenges_match_fk;
alter table public.challenges add constraint challenges_match_fk foreign key (match_id) references public.matches (id) on delete set null;

-- One row per player per match; created when the player starts, completed on finish.
create table if not exists public.match_attempts (
  match_id    uuid not null references public.matches (id) on delete cascade,
  user_id     uuid not null references public.users (id) on delete cascade,
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  score       int check (score between 0 and 1000),
  details     jsonb,
  primary key (match_id, user_id)
);
create index if not exists match_attempts_user_idx on public.match_attempts (user_id, finished_at desc);

create table if not exists public.player_stats (
  user_id        uuid not null references public.users (id) on delete cascade,
  game_id        text not null references public.games (id),
  games_played   int not null default 0,
  wins           int not null default 0,
  losses         int not null default 0,
  draws          int not null default 0,
  runs           int not null default 0,      -- verified scored runs (competitive + practice)
  total_score    bigint not null default 0,
  highest_score  int not null default 0,
  rating         int not null default 1200,
  updated_at     timestamptz not null default now(),
  average_score  numeric generated always as (case when runs > 0 then round(total_score::numeric / runs, 1) else 0 end) stored,
  win_percentage numeric generated always as (case when games_played > 0 then round(100.0 * wins / games_played, 1) else 0 end) stored,
  primary key (user_id, game_id)
);
create index if not exists player_stats_game_best_idx on public.player_stats (game_id, highest_score desc);
create index if not exists player_stats_game_rating_idx on public.player_stats (game_id, rating desc);

create table if not exists public.achievements (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references public.users (id) on delete cascade,
  name         text not null,
  unlocked_at  timestamptz not null default now(),
  unique (user_id, name)
);

create table if not exists public.notifications (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.users (id) on delete cascade,
  kind        text not null,
  body        text not null,
  link        text,
  read        boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);

create table if not exists public.point_transactions (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.users (id) on delete cascade,
  delta       int not null,
  reason      text not null,
  created_at  timestamptz not null default now()
);
create index if not exists point_transactions_user_idx on public.point_transactions (user_id, created_at desc);

-- ---------------------------------------------------------------------
-- Private tables (not exposed through the API at all)
-- ---------------------------------------------------------------------

create table if not exists wager_private.match_secrets (
  match_id uuid primary key references public.matches (id) on delete cascade,
  content  jsonb not null
);

create table if not exists wager_private.attempt_state (
  match_id uuid not null,
  user_id  uuid not null,
  state    jsonb not null default '{}'::jsonb,
  primary key (match_id, user_id),
  foreign key (match_id, user_id) references public.match_attempts (match_id, user_id) on delete cascade
);

create table if not exists wager_private.matchmaking_queue (
  user_id      uuid primary key references public.users (id) on delete cascade,
  game_id      text not null references public.games (id),
  rating       int not null,
  joined_at    timestamptz not null default now(),
  heartbeat_at timestamptz not null default now(),
  match_id     uuid references public.matches (id) on delete cascade
);
create index if not exists queue_game_idx on wager_private.matchmaking_queue (game_id, joined_at) where match_id is null;

create table if not exists wager_private.rate_limits (
  user_id      uuid not null,
  action       text not null,
  window_start timestamptz not null,
  hits         int not null default 0,
  primary key (user_id, action, window_start)
);

create table if not exists wager_private.typing_passages (
  id         int generated always as identity primary key,
  difficulty smallint not null,
  body       text not null
);

-- ---------------------------------------------------------------------
-- Seed data
-- ---------------------------------------------------------------------

insert into public.games (id, name, category, description, difficulty, is_active, time_limit_s, sort_order) values
  ('reaction',   'Reaction Test',       'Reflex',      'Wait for the signal, then strike. Five rounds where every millisecond counts.', 1, true,  75,  1),
  ('memory',     'Memory Master',       'Memory',      'Memorize growing sequences of numbers and symbols, then reproduce them flawlessly.', 2, true, 300, 2),
  ('math',       'Mental Math',         'Mathematics', 'Solve rapid-fire arithmetic against a 60-second clock. Streaks multiply your score.', 2, true, 62, 3),
  ('typing',     'Typing Race',         'Precision',   'Type the passage as fast and as accurately as you can. Speed and accuracy both count.', 2, true, 125, 4),
  ('pattern',    'Pattern Recognition', 'Strategy',    'Spot the rule behind visual and numeric sequences and pick what comes next.', 3, true, 240, 5),
  ('chess',      'Chess',               'Strategy',    'Classic blitz chess with ranked matchmaking.', 3, false, 600, 6),
  ('geography',  'Geography Challenge', 'Knowledge',   'Flags, capitals and borders.', 2, false, 180, 7),
  ('precision',  'Precision Challenge', 'Precision',   'Hit shrinking targets with pixel-perfect accuracy.', 3, false, 60, 8),
  ('colorrush',  'Color Rush',          'Reflex',      'Does the word match its color? Decide in a split second.', 2, false, 45, 9),
  ('wordhunt',   'Word Hunt',           'Knowledge',   'Find as many words as you can in a grid of letters.', 2, false, 90, 10),
  ('sudoku',     'Sudoku Sprint',       'Mathematics', 'Head-to-head mini sudoku.', 3, false, 300, 11),
  ('cardflip',   'Card Flip',           'Memory',      'Flip, remember, match.', 1, false, 60, 12)
on conflict (id) do update set name = excluded.name, category = excluded.category, description = excluded.description,
  difficulty = excluded.difficulty, is_active = excluded.is_active, time_limit_s = excluded.time_limit_s, sort_order = excluded.sort_order;

insert into wager_private.typing_passages (difficulty, body)
select * from (values
  (2, 'Great players are not born in a single match. They are built through thousands of quiet repetitions, small corrections and the patience to keep improving when nobody is watching the scoreboard.'),
  (2, 'The river bent around the old stone bridge where the town gathered every summer evening. Children raced paper boats while their parents traded stories about storms, harvests and the year the water rose.'),
  (2, 'A good strategy is simple enough to explain and flexible enough to survive contact with reality. The best competitors adapt in the moment, trusting their preparation while staying ready for surprises.'),
  (2, 'Morning light spilled across the quiet harbor as the fishing boats returned. Gulls circled overhead, nets were hauled onto the dock, and the market slowly woke to the smell of salt and fresh bread.'),
  (2, 'Speed means very little without control. Typing quickly is impressive, but typing quickly and accurately is what separates a casual player from someone who can win under real pressure.'),
  (2, 'Every great city has a rhythm of its own. Trains hum beneath the streets, cafes open their doors before sunrise, and millions of people move together in a pattern nobody ever fully planned.'),
  (2, 'The mountain trail was steep and narrow, but the view from the summit made every step worthwhile. Clouds drifted below the ridge while the valley stretched out green and gold toward the horizon.'),
  (3, 'In 1969, roughly 600 million people watched the Moon landing live; today, a single stream can reach 5 million viewers in minutes. Technology changes fast, but curiosity, it seems, is constant.'),
  (3, 'Quick question: can you type "precision" without looking? Most people average 40 words per minute, while elite typists exceed 120 WPM with near-perfect accuracy (often 98% or higher).'),
  (3, 'Rule #1: stay calm. Rule #2: read the whole sentence before you start; commas, quotes and numbers like 3.14 or 2,048 are where most competitors lose valuable seconds.')
) v(d, b)
where not exists (select 1 from wager_private.typing_passages);

-- ---------------------------------------------------------------------
-- Internal helpers
-- ---------------------------------------------------------------------

create or replace function wager_private.rnd(a int, b int) returns int
language sql volatile as $$ select a + floor(random() * (b - a + 1))::int $$;

create or replace function wager_private.jpick(arr jsonb) returns jsonb
language sql volatile as $$ select arr -> floor(random() * jsonb_array_length(arr))::int $$;

create or replace function wager_private.jshuffle(arr jsonb) returns jsonb
language sql volatile as $$ select coalesce(jsonb_agg(v order by random()), '[]'::jsonb) from jsonb_array_elements(arr) v $$;

create or replace function wager_private.require_user() returns uuid
language plpgsql stable as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  return uid;
end $$;

create or replace function wager_private.rate_limit(p_uid uuid, p_action text, p_max int, p_window_s int) returns void
language plpgsql as $$
declare
  w timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_s) * p_window_s);
  h int;
begin
  insert into wager_private.rate_limits as r (user_id, action, window_start, hits)
  values (p_uid, p_action, w, 1)
  on conflict (user_id, action, window_start) do update set hits = r.hits + 1
  returning hits into h;
  if h > p_max then raise exception 'rate_limited'; end if;
  if random() < 0.02 then delete from wager_private.rate_limits where window_start < now() - interval '1 day'; end if;
end $$;

create or replace function wager_private.add_points(p_uid uuid, p_delta int, p_reason text) returns void
language plpgsql as $$
begin
  if p_delta = 0 then return; end if;
  update public.users set points = points + p_delta where id = p_uid and points + p_delta >= 0;
  if not found then raise exception 'insufficient_points'; end if;
  insert into public.point_transactions (user_id, delta, reason) values (p_uid, p_delta, left(p_reason, 120));
end $$;

create or replace function wager_private.notify(p_uid uuid, p_kind text, p_body text, p_link text default null) returns void
language sql as $$
  insert into public.notifications (user_id, kind, body, link) values (p_uid, p_kind, left(p_body, 300), p_link);
$$;

-- ---------------------------------------------------------------------
-- New-user trigger: creates the WAGER profile on first Google sign-in
-- ---------------------------------------------------------------------

create or replace function wager_private.handle_new_user() returns trigger
language plpgsql security definer set search_path = public, wager_private, pg_temp as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  base text;
  candidate text;
  n int := 0;
  pic text;
begin
  base := regexp_replace(coalesce(meta ->> 'full_name', meta ->> 'name', split_part(coalesce(new.email, ''), '@', 1), ''), '[^A-Za-z0-9_.-]', '', 'g');
  if length(base) < 3 then base := 'Player' || base; end if;
  base := left(base, 14);
  candidate := base;
  while exists (select 1 from public.users where lower(username) = lower(candidate)) loop
    n := n + 1;
    candidate := base || wager_private.rnd(1000, 9999)::text;
    if n > 25 then candidate := 'Player' || substr(replace(new.id::text, '-', ''), 1, 10); exit; end if;
  end loop;
  pic := coalesce(meta ->> 'avatar_url', meta ->> 'picture');
  if pic is not null and (pic !~ '^https://' or length(pic) > 600) then pic := null; end if;

  insert into public.users (id, username, email, avatar_url, avatar_hue)
  values (new.id, candidate, new.email, pic, wager_private.rnd(0, 359))
  on conflict (id) do nothing;
  if found then
    insert into public.point_transactions (user_id, delta, reason) values (new.id, 10000, 'Welcome bonus');
    perform wager_private.notify(new.id, 'welcome', 'Welcome to WAGER! 10,000 virtual competition points have been added to your balance.');
  end if;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function wager_private.handle_new_user();

-- Keep the stored email in sync if it changes in auth.
create or replace function wager_private.handle_user_email() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.users set email = new.email where id = new.id;
  return new;
end $$;
drop trigger if exists on_auth_user_email on auth.users;
create trigger on_auth_user_email after update of email on auth.users
  for each row execute function wager_private.handle_user_email();

-- Validate profile edits made directly through the API.
create or replace function wager_private.users_guard() returns trigger
language plpgsql as $$
begin
  new.username := btrim(new.username);
  if new.country = '' then new.country := null; end if;
  return new;
end $$;
drop trigger if exists users_guard on public.users;
create trigger users_guard before update on public.users for each row execute function wager_private.users_guard();
