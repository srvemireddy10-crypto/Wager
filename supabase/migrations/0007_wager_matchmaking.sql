-- =====================================================================
-- WAGER — production matchmaking & reliability
--   * realtime "match found" push to the waiting player (polling stays as fallback)
--   * early forfeits: ranked no-shows and opponents past the game's time limit
--   * live queue counts per game, client error log, extra indexes
--   * pg_cron schedule for the sweep (when the extension is available)
-- Run after 0001–0006. Safe to re-run.
-- =====================================================================

-- Realtime push ---------------------------------------------------------------
-- Each queue entry gets an unguessable topic. The waiting client subscribes to it;
-- when someone pairs with them the server broadcasts the match id there.
alter table wager_private.matchmaking_queue add column if not exists notify_topic text;

create or replace function wager_private.push(p_topic text, p_event text, p_payload jsonb) returns void
language plpgsql as $$
begin
  if p_topic is null then return; end if;
  begin
    execute 'select realtime.send($1, $2, $3, false)' using p_payload, p_event, p_topic;
  exception when others then
    null;   -- Realtime unavailable (e.g. local tests): clients fall back to polling queue_status
  end;
end $$;

-- Pairs p_uid with the closest-rated waiting player for p_game. Serialized per game,
-- so a waiting player can only ever be taken by one opponent.
create or replace function wager_private.try_pair(p_uid uuid, p_game text) returns uuid
language plpgsql as $$
declare opp record; my_rating int; mid uuid; lim int;
begin
  perform pg_advisory_xact_lock(hashtext('wager_mm:' || p_game));
  -- never pair someone who is already in a live ranked match
  if exists (select 1 from public.matches where status = 'active' and mode = 'ranked' and p_uid in (player1, player2) and ends_at > now()) then
    return null;
  end if;
  select rating into my_rating from public.users where id = p_uid;
  select q.* into opp from wager_private.matchmaking_queue q
   where q.game_id = p_game and q.user_id <> p_uid and q.match_id is null and q.heartbeat_at > now() - interval '20 seconds'
     and not exists (select 1 from public.matches mm where mm.status = 'active' and mm.mode = 'ranked'
                     and q.user_id in (mm.player1, mm.player2) and mm.ends_at > now())
   order by abs(q.rating - my_rating), q.joined_at limit 1 for update skip locked;
  if not found then return null; end if;
  select time_limit_s into lim from public.games where id = p_game;
  mid := wager_private.create_match(p_game, 'ranked', 2, opp.user_id, p_uid,
           now() + interval '6 seconds', now() + interval '6 seconds' + make_interval(secs => lim + 45), null);
  update wager_private.matchmaking_queue set match_id = mid where user_id = opp.user_id;
  delete from wager_private.matchmaking_queue where user_id = p_uid;
  perform wager_private.push(opp.notify_topic, 'matched', jsonb_build_object('match_id', mid));
  return mid;
end $$;

create or replace function public.join_queue(p_game text) returns jsonb
language plpgsql security definer set search_path = public, wager_private, pg_temp as $$
declare uid uuid := wager_private.require_user(); mid uuid; r int; topic text;
begin
  perform wager_private.rate_limit(uid, 'queue', 20, 60);
  perform wager_private.sweep();
  if not exists (select 1 from public.games where id = p_game and is_active) then raise exception 'game_unavailable'; end if;
  select id into mid from public.matches
   where status = 'active' and mode = 'ranked' and uid in (player1, player2) and ends_at > now() limit 1;
  if found then return jsonb_build_object('status', 'matched', 'match_id', mid); end if;
  mid := wager_private.try_pair(uid, p_game);
  if mid is not null then return jsonb_build_object('status', 'matched', 'match_id', mid); end if;
  select rating into r from public.users where id = uid;
  topic := 'mm-' || replace(gen_random_uuid()::text, '-', '');
  insert into wager_private.matchmaking_queue (user_id, game_id, rating, notify_topic) values (uid, p_game, r, topic)
  on conflict (user_id) do update set game_id = excluded.game_id, rating = excluded.rating, notify_topic = excluded.notify_topic,
    joined_at = now(), heartbeat_at = now(), match_id = null;
  return jsonb_build_object('status', 'queued', 'topic', topic,
    'queue_size', (select count(*) from wager_private.matchmaking_queue where game_id = p_game and match_id is null and heartbeat_at > now() - interval '20 seconds'));
end $$;

create or replace function public.queue_status() returns jsonb
language plpgsql security definer set search_path = public, wager_private, pg_temp as $$
declare uid uuid := wager_private.require_user(); q record; mid uuid;
begin
  perform wager_private.rate_limit(uid, 'queue_poll', 90, 60);
  select * into q from wager_private.matchmaking_queue where user_id = uid for update;
  if not found then
    select id into mid from public.matches where status = 'active' and mode = 'ranked' and uid in (player1, player2)
      and created_at > now() - interval '2 minutes' order by created_at desc limit 1;
    if found then return jsonb_build_object('status', 'matched', 'match_id', mid); end if;
    return jsonb_build_object('status', 'idle');
  end if;
  if q.match_id is not null then
    delete from wager_private.matchmaking_queue where user_id = uid;
    return jsonb_build_object('status', 'matched', 'match_id', q.match_id);
  end if;
  update wager_private.matchmaking_queue set heartbeat_at = now() where user_id = uid;
  mid := wager_private.try_pair(uid, q.game_id);
  if mid is not null then return jsonb_build_object('status', 'matched', 'match_id', mid); end if;
  return jsonb_build_object('status', 'waiting', 'game_id', q.game_id, 'since', q.joined_at, 'server_now', now(), 'topic', q.notify_topic,
    'queue_size', (select count(*) from wager_private.matchmaking_queue where game_id = q.game_id and match_id is null and heartbeat_at > now() - interval '20 seconds'));
end $$;

-- Early forfeits -----------------------------------------------------------------
-- A finished player shouldn't wait for the full deadline when the opponent
--   * never started a ranked match within 45 s of the synchronized start, or
--   * started but is now 30 s past the game's own time limit (they can't finish legitimately).
create or replace function wager_private.forfeit_due(p_match uuid) returns boolean
language plpgsql stable as $$
declare m public.matches; a1 public.match_attempts; a2 public.match_attempts; u public.match_attempts; lim int;
begin
  select * into m from public.matches where id = p_match;
  if not found or m.status <> 'active' or m.mode = 'practice' then return false; end if;
  select * into a1 from public.match_attempts where match_id = m.id and user_id = m.player1;   -- all-null when never started
  select * into a2 from public.match_attempts where match_id = m.id and user_id = m.player2;
  if (a1.finished_at is not null) = (a2.finished_at is not null) then return false; end if;   -- need exactly one finisher
  u := case when a1.finished_at is null then a1 else a2 end;                                  -- the unfinished side
  select time_limit_s into lim from public.games where id = m.game_id;
  if u.started_at is null then
    return m.mode = 'ranked' and now() > m.start_at + interval '45 seconds';
  end if;
  return now() > u.started_at + make_interval(secs => lim + 30);
end $$;

create or replace function public.claim_forfeit(p_match uuid) returns jsonb
language plpgsql security definer set search_path = public, wager_private, pg_temp as $$
declare uid uuid := wager_private.require_user(); m public.matches; mine public.match_attempts;
begin
  perform wager_private.rate_limit(uid, 'claim', 30, 60);
  select * into m from public.matches where id = p_match;
  if not found or uid not in (m.player1, coalesce(m.player2, m.player1)) or m.mode = 'practice' then raise exception 'match_not_found'; end if;
  if m.status <> 'active' then return jsonb_build_object('status', m.status); end if;
  select * into mine from public.match_attempts where match_id = m.id and user_id = uid;
  if mine.finished_at is null then return jsonb_build_object('status', 'active', 'reason', 'finish_first'); end if;
  if wager_private.forfeit_due(m.id) then
    perform wager_private.finalize_match(m.id, true);
    return jsonb_build_object('status', 'completed');
  end if;
  return jsonb_build_object('status', 'active');
end $$;

-- Sweep: deadlines, early forfeits, expired challenges, stale queue entries.
create or replace function wager_private.sweep() returns void
language plpgsql as $$
declare r record;
begin
  for r in select id, mode from public.matches where status = 'active' and ends_at < now() order by ends_at limit 50 loop
    if r.mode = 'practice' then
      update public.matches set status = 'abandoned', ended_at = now(), result_reason = 'unfinished' where id = r.id and status = 'active';
    else
      perform wager_private.finalize_match(r.id, true);
    end if;
  end loop;
  for r in select id from public.matches where status = 'active' and mode <> 'practice' and ends_at >= now()
           and created_at < now() - interval '40 seconds' order by created_at limit 100 loop
    if wager_private.forfeit_due(r.id) then perform wager_private.finalize_match(r.id, true); end if;
  end loop;
  for r in select * from public.challenges where status = 'open' and expires_at < now() for update skip locked limit 50 loop
    update public.challenges set status = 'expired' where id = r.id;
    perform wager_private.add_points(r.creator_id, r.stake, 'Refund (expired): ' || r.title);
    perform wager_private.notify(r.creator_id, 'challenge', 'Your challenge "' || r.title || '" expired with no taker. Entry refunded.', '#/challenges?tab=mine');
  end loop;
  delete from wager_private.matchmaking_queue where match_id is null and heartbeat_at < now() - interval '20 seconds';
  delete from wager_private.matchmaking_queue where match_id is not null and joined_at < now() - interval '15 minutes';
end $$;

-- Live counts -------------------------------------------------------------------------
create or replace function public.queue_counts() returns jsonb
language sql stable security definer set search_path = public, wager_private, pg_temp as $$
  select jsonb_build_object(
    'queues', coalesce((select jsonb_object_agg(game_id, n) from (
        select game_id, count(*) n from wager_private.matchmaking_queue
        where match_id is null and heartbeat_at > now() - interval '20 seconds' group by game_id) q), '{}'::jsonb),
    'in_matches', (select count(*) from public.matches where status = 'active' and mode = 'ranked' and start_at > now() - interval '15 minutes'),
    'online', (select count(*) from public.users where last_active_at > now() - interval '5 minutes'));
$$;

-- Client error log ---------------------------------------------------------------------
create table if not exists wager_private.client_errors (
  id         bigint generated always as identity primary key,
  user_id    uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now(),
  message    text not null,
  context    jsonb
);
create index if not exists client_errors_time_idx on wager_private.client_errors (created_at desc);
alter table wager_private.client_errors enable row level security;
revoke all on wager_private.client_errors from public, anon, authenticated;

create or replace function public.log_client_error(p_message text, p_context jsonb default '{}'::jsonb) returns void
language plpgsql security definer set search_path = public, wager_private, pg_temp as $$
declare uid uuid := wager_private.require_user();
begin
  perform wager_private.rate_limit(uid, 'client_error', 20, 600);
  insert into wager_private.client_errors (user_id, message, context)
  values (uid, left(coalesce(p_message, ''), 500),
          case when p_context is null or length(p_context::text) > 2000 then jsonb_build_object('truncated', true) else p_context end);
  if random() < 0.01 then delete from wager_private.client_errors where created_at < now() - interval '30 days'; end if;
end $$;

-- Indexes for hot paths ------------------------------------------------------------------
create index if not exists challenges_expiry_idx on public.challenges (expires_at) where status = 'open';
create index if not exists rate_limits_window_idx on wager_private.rate_limits (window_start);
create index if not exists queue_waiting_idx on wager_private.matchmaking_queue (game_id, heartbeat_at) where match_id is null;
create index if not exists matches_active_created_idx on public.matches (created_at) where status = 'active';

-- Privileges -----------------------------------------------------------------------------
revoke execute on function public.claim_forfeit(uuid), public.queue_counts(), public.log_client_error(text, jsonb)
  from public, anon, authenticated;
grant execute on function public.queue_counts() to anon, authenticated;
grant execute on function public.claim_forfeit(uuid), public.log_client_error(text, jsonb) to authenticated;
revoke execute on all functions in schema wager_private from public, anon, authenticated;

-- Scheduled sweep (every minute) where pg_cron is available (it is on Supabase).
do $cron$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('wager-sweep', '* * * * *', 'select wager_private.sweep()');
  end if;
exception when others then
  raise notice 'pg_cron not scheduled: % — enable it under Database → Extensions, then re-run this block', sqlerrm;
end $cron$;
