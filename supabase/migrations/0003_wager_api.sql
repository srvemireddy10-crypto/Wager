-- =====================================================================
-- WAGER — match lifecycle, matchmaking, challenges, read APIs, RLS
-- =====================================================================

-- ---------------------------------------------------------------------
-- Internal lifecycle
-- ---------------------------------------------------------------------

create or replace function wager_private.create_match(p_game text, p_mode text, p_d int, p1 uuid, p2 uuid,
  p_start timestamptz, p_ends timestamptz, p_challenge uuid) returns uuid
language plpgsql as $$
declare mid uuid; content jsonb;
begin
  content := wager_private.generate_content(p_game, p_d);
  if content is null then raise exception 'game_unavailable'; end if;
  insert into public.matches (game_id, mode, difficulty, player1, player2, start_at, ends_at, challenge_id)
  values (p_game, p_mode, p_d, p1, p2, p_start, p_ends, p_challenge) returning id into mid;
  insert into wager_private.match_secrets (match_id, content) values (mid, content);
  return mid;
end $$;

create or replace function wager_private.grant_achievements(p_uid uuid) returns void
language plpgsql as $$
declare
  u public.users;
  names text[] := '{}';
  label text;
  n text;
  games_with_runs int;
  best int;
begin
  select * into u from public.users where id = p_uid;
  if not found then return; end if;
  select count(*) filter (where runs > 0), coalesce(max(highest_score), 0) into games_with_runs, best
    from public.player_stats where user_id = p_uid;
  if u.games_played >= 1 or games_with_runs >= 1 then names := array_append(names, 'first_match'); end if;
  if u.wins >= 1 then names := array_append(names, 'first_win'); end if;
  if u.best_streak >= 3 then names := array_append(names, 'streak3'); end if;
  if games_with_runs >= 5 then names := array_append(names, 'polymath'); end if;
  if best >= 800 then names := array_append(names, 'elite_run'); end if;
  if u.games_played >= 25 then names := array_append(names, 'regular'); end if;
  if u.rating >= 1300 then names := array_append(names, 'gold_tier'); end if;
  if exists (select 1 from public.challenges where creator_id = p_uid) then names := array_append(names, 'challenger'); end if;
  foreach n in array names loop
    insert into public.achievements (user_id, name) values (p_uid, n) on conflict (user_id, name) do nothing;
    if found then
      label := case n when 'first_match' then 'First Blood' when 'first_win' then 'Victor' when 'streak3' then 'Hot Hand'
        when 'polymath' then 'Polymath' when 'elite_run' then 'Elite Run' when 'regular' then 'Regular'
        when 'gold_tier' then 'Gold Tier' when 'challenger' then 'Challenger' else n end;
      perform wager_private.notify(p_uid, 'achievement', 'Achievement unlocked: ' || label, '#/profile');
    end if;
  end loop;
end $$;

-- Applies the verified result of a two-player match exactly once.
create or replace function wager_private.finalize_match(p_match uuid, p_force boolean) returns void
language plpgsql as $$
declare
  m public.matches;
  a1 public.match_attempts; a2 public.match_attempts;
  s1 int; s2 int; o1 numeric; w uuid; reason text;
  r1 int; r2 int; d1 int; gr1 int; gr2 int; gd1 int;
  ch public.challenges;
  gname text; n1 text; n2 text;
begin
  select * into m from public.matches where id = p_match for update;
  if not found or m.status <> 'active' or m.mode = 'practice' then return; end if;

  select * into a1 from public.match_attempts where match_id = m.id and user_id = m.player1;
  select * into a2 from public.match_attempts where match_id = m.id and user_id = m.player2;
  if not p_force and (a1.finished_at is null or a2.finished_at is null) then return; end if;

  s1 := case when a1.finished_at is not null then a1.score end;
  s2 := case when a2.finished_at is not null then a2.score end;
  select name into gname from public.games where id = m.game_id;

  if s1 is null and s2 is null then
    update public.matches set status = 'abandoned', ended_at = now(), result_reason = 'no_show' where id = m.id;
    if m.challenge_id is not null then
      select * into ch from public.challenges where id = m.challenge_id for update;
      update public.challenges set status = 'completed' where id = ch.id;
      perform wager_private.add_points(ch.creator_id, ch.stake, 'Refund (no-show): ' || ch.title);
      perform wager_private.add_points(ch.opponent_id, ch.stake, 'Refund (no-show): ' || ch.title);
    end if;
    return;
  end if;

  reason := case when s1 is null or s2 is null then 'forfeit' else 'score' end;
  o1 := case when s1 is null then 0 when s2 is null then 1 when s1 > s2 then 1 when s1 < s2 then 0 else 0.5 end;
  w := case o1 when 1 then m.player1 when 0 then m.player2 else null end;

  -- Overall rating (Elo, K=32). Lock rows in a stable order to avoid deadlocks.
  perform 1 from public.users where id in (m.player1, m.player2) order by id for update;
  select rating into r1 from public.users where id = m.player1;
  select rating into r2 from public.users where id = m.player2;
  d1 := round(32 * (o1 - 1 / (1 + power(10, (r2 - r1) / 400.0))));

  update public.users set
    rating = greatest(100, rating + d1), games_played = games_played + 1,
    wins = wins + (o1 = 1)::int, losses = losses + (o1 = 0)::int, draws = draws + (o1 = 0.5)::int,
    current_streak = case when o1 = 1 then current_streak + 1 else 0 end,
    best_streak = greatest(best_streak, case when o1 = 1 then current_streak + 1 else 0 end),
    xp = xp + 12 + coalesce(s1, 0) / 7, last_active_at = now()
  where id = m.player1;
  update public.users set
    rating = greatest(100, rating - d1), games_played = games_played + 1,
    wins = wins + (o1 = 0)::int, losses = losses + (o1 = 1)::int, draws = draws + (o1 = 0.5)::int,
    current_streak = case when o1 = 0 then current_streak + 1 else 0 end,
    best_streak = greatest(best_streak, case when o1 = 0 then current_streak + 1 else 0 end),
    xp = xp + 12 + coalesce(s2, 0) / 7, last_active_at = now()
  where id = m.player2;

  -- Per-game rating and stats
  insert into public.player_stats (user_id, game_id) values (m.player1, m.game_id), (m.player2, m.game_id) on conflict do nothing;
  perform 1 from public.player_stats where game_id = m.game_id and user_id in (m.player1, m.player2) order by user_id for update;
  select rating into gr1 from public.player_stats where user_id = m.player1 and game_id = m.game_id;
  select rating into gr2 from public.player_stats where user_id = m.player2 and game_id = m.game_id;
  gd1 := round(32 * (o1 - 1 / (1 + power(10, (gr2 - gr1) / 400.0))));
  update public.player_stats set games_played = games_played + 1,
    wins = wins + (o1 = 1)::int, losses = losses + (o1 = 0)::int, draws = draws + (o1 = 0.5)::int,
    runs = runs + (s1 is not null)::int, total_score = total_score + coalesce(s1, 0),
    highest_score = greatest(highest_score, coalesce(s1, 0)), rating = greatest(100, rating + gd1), updated_at = now()
  where user_id = m.player1 and game_id = m.game_id;
  update public.player_stats set games_played = games_played + 1,
    wins = wins + (o1 = 0)::int, losses = losses + (o1 = 1)::int, draws = draws + (o1 = 0.5)::int,
    runs = runs + (s2 is not null)::int, total_score = total_score + coalesce(s2, 0),
    highest_score = greatest(highest_score, coalesce(s2, 0)), rating = greatest(100, rating - gd1), updated_at = now()
  where user_id = m.player2 and game_id = m.game_id;

  update public.matches set status = 'completed', ended_at = now(), player1_score = s1, player2_score = s2,
    winner = w, result_reason = reason, player1_rating_delta = d1, player2_rating_delta = -d1
  where id = m.id;

  -- Challenge payout (virtual points)
  if m.challenge_id is not null then
    select * into ch from public.challenges where id = m.challenge_id for update;
    update public.challenges set status = 'completed' where id = ch.id;
    if ch.stake > 0 then
      if w is null then
        perform wager_private.add_points(ch.creator_id, ch.stake, 'Refund (draw): ' || ch.title);
        perform wager_private.add_points(ch.opponent_id, ch.stake, 'Refund (draw): ' || ch.title);
      else
        perform wager_private.add_points(w, ch.stake * 2, 'Won challenge: ' || ch.title);
      end if;
    end if;
  end if;

  select username into n1 from public.users where id = m.player1;
  select username into n2 from public.users where id = m.player2;
  perform wager_private.notify(m.player1, 'match_result',
    case o1 when 1 then 'You beat ' when 0 then 'You lost to ' else 'You drew with ' end || n2 || ' in ' || gname ||
    ' (' || coalesce(s1::text, 'forfeit') || ' – ' || coalesce(s2::text, 'forfeit') || ').', '#/match/' || m.id);
  perform wager_private.notify(m.player2, 'match_result',
    case o1 when 0 then 'You beat ' when 1 then 'You lost to ' else 'You drew with ' end || n1 || ' in ' || gname ||
    ' (' || coalesce(s2::text, 'forfeit') || ' – ' || coalesce(s1::text, 'forfeit') || ').', '#/match/' || m.id);

  perform wager_private.grant_achievements(m.player1);
  perform wager_private.grant_achievements(m.player2);
end $$;

-- Closes overdue matches, expires stale challenges, clears dead queue entries.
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
  for r in select * from public.challenges where status = 'open' and expires_at < now() for update skip locked limit 50 loop
    update public.challenges set status = 'expired' where id = r.id;
    perform wager_private.add_points(r.creator_id, r.stake, 'Refund (expired): ' || r.title);
    perform wager_private.notify(r.creator_id, 'challenge', 'Your challenge "' || r.title || '" expired with no taker. Entry refunded.', '#/challenges?tab=mine');
  end loop;
  delete from wager_private.matchmaking_queue where match_id is null and heartbeat_at < now() - interval '20 seconds';
end $$;

-- Pairs p_uid with the closest-rated waiting player for p_game. Serialized per game.
create or replace function wager_private.try_pair(p_uid uuid, p_game text) returns uuid
language plpgsql as $$
declare opp record; my_rating int; mid uuid; lim int;
begin
  perform pg_advisory_xact_lock(hashtext('wager_mm:' || p_game));
  select rating into my_rating from public.users where id = p_uid;
  select q.* into opp from wager_private.matchmaking_queue q
   where q.game_id = p_game and q.user_id <> p_uid and q.match_id is null and q.heartbeat_at > now() - interval '20 seconds'
   order by abs(q.rating - my_rating), q.joined_at limit 1 for update;
  if not found then return null; end if;
  select time_limit_s into lim from public.games where id = p_game;
  mid := wager_private.create_match(p_game, 'ranked', 2, opp.user_id, p_uid,
           now() + interval '6 seconds', now() + interval '6 seconds' + make_interval(secs => lim + 45), null);
  update wager_private.matchmaking_queue set match_id = mid where user_id = opp.user_id;
  delete from wager_private.matchmaking_queue where user_id = p_uid;
  return mid;
end $$;

-- ---------------------------------------------------------------------
-- Public API (SECURITY DEFINER). Callable via supabase.rpc().
-- ---------------------------------------------------------------------

create or replace function public.get_my_profile() returns jsonb
language plpgsql security definer set search_path = public, wager_private, pg_temp as $$
declare uid uuid := wager_private.require_user(); u public.users;
begin
  update public.users set last_active_at = now() where id = uid returning * into u;
  if not found then raise exception 'profile_missing'; end if;
  return to_jsonb(u) || jsonb_build_object(
    'unread', (select count(*) from public.notifications where user_id = uid and not read),
    'bonus_ready', u.last_bonus_at is null or u.last_bonus_at < now() - interval '24 hours',
    'rank', case when u.games_played > 0 then (select count(*) + 1 from public.users where games_played > 0 and rating > u.rating) end);
end $$;

create or replace function public.touch() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := wager_private.require_user(); p int;
begin
  update public.users set last_active_at = now() where id = uid returning points into p;
  return jsonb_build_object('points', p, 'unread', (select count(*) from public.notifications where user_id = uid and not read));
end $$;

create or replace function public.claim_daily_bonus() returns jsonb
language plpgsql security definer set search_path = public, wager_private, pg_temp as $$
declare uid uuid := wager_private.require_user(); last timestamptz;
begin
  select last_bonus_at into last from public.users where id = uid for update;
  if last is not null and last > now() - interval '24 hours' then
    return jsonb_build_object('claimed', false, 'next_at', last + interval '24 hours');
  end if;
  update public.users set last_bonus_at = now() where id = uid;
  perform wager_private.add_points(uid, 500, 'Daily bonus');
  return jsonb_build_object('claimed', true, 'amount', 500);
end $$;

create or replace function public.get_notifications() returns jsonb
language sql security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(to_jsonb(n) order by n.created_at desc), '[]'::jsonb)
  from (select id, kind, body, link, read, created_at from public.notifications
        where user_id = wager_private.require_user() order by created_at desc limit 40) n;
$$;

create or replace function public.mark_notifications_read() returns void
language sql security definer set search_path = public, pg_temp as $$
  update public.notifications set read = true where user_id = wager_private.require_user() and not read;
$$;

-- Practice --------------------------------------------------------------

create or replace function public.start_practice(p_game text, p_difficulty int) returns uuid
language plpgsql security definer set search_path = public, wager_private, pg_temp as $$
declare uid uuid := wager_private.require_user(); lim int;
begin
  perform wager_private.rate_limit(uid, 'practice', 30, 60);
  if p_difficulty not between 1 and 3 then raise exception 'invalid_input'; end if;
  select time_limit_s into lim from public.games where id = p_game and is_active;
  if not found then raise exception 'game_unavailable'; end if;
  -- close any unfinished practice runs
  update public.matches set status = 'abandoned', ended_at = now(), result_reason = 'unfinished'
   where player1 = uid and mode = 'practice' and status = 'active';
  return wager_private.create_match(p_game, 'practice', p_difficulty, uid, null, now(), now() + make_interval(secs => lim + 120), null);
end $$;

-- Attempts (shared by practice, ranked and challenge matches) -----------

create or replace function public.begin_attempt(p_match uuid) returns jsonb
language plpgsql security definer set search_path = public, wager_private, pg_temp as $$
declare uid uuid := wager_private.require_user(); m public.matches; a public.match_attempts; c jsonb; st jsonb;
begin
  perform wager_private.rate_limit(uid, 'begin', 30, 60);
  select * into m from public.matches where id = p_match;
  if not found or uid not in (m.player1, coalesce(m.player2, m.player1)) then raise exception 'match_not_found'; end if;
  if m.status <> 'active' or now() > m.ends_at then raise exception 'match_closed'; end if;
  if m.mode = 'ranked' and now() < m.start_at - interval '750 milliseconds' then raise exception 'too_early'; end if;

  insert into public.match_attempts (match_id, user_id) values (m.id, uid) on conflict do nothing;
  select * into a from public.match_attempts where match_id = m.id and user_id = uid;
  if a.finished_at is not null then raise exception 'already_finished'; end if;
  insert into wager_private.attempt_state (match_id, user_id, state) values (m.id, uid, wager_private.initial_state(m.game_id))
  on conflict do nothing;
  select state into st from wager_private.attempt_state where match_id = m.id and user_id = uid;
  select content into c from wager_private.match_secrets where match_id = m.id;
  return jsonb_build_object('match_id', m.id, 'game_id', m.game_id, 'difficulty', m.difficulty,
    'started_at', a.started_at, 'server_now', now(), 'resumed', a.started_at < now() - interval '2 seconds',
    'content', wager_private.public_view(m.game_id, c, st));
end $$;

create or replace function public.attempt_action(p_match uuid, p_action text, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = public, wager_private, pg_temp as $$
declare uid uuid := wager_private.require_user(); m public.matches; a public.match_attempts; c jsonb; st jsonb; res jsonb;
begin
  perform wager_private.rate_limit(uid, 'action', 300, 60);
  select * into m from public.matches where id = p_match;
  if not found or uid not in (m.player1, coalesce(m.player2, m.player1)) then raise exception 'match_not_found'; end if;
  if m.status <> 'active' then raise exception 'match_closed'; end if;
  select * into a from public.match_attempts where match_id = m.id and user_id = uid for update;
  if not found then raise exception 'not_started'; end if;
  if a.finished_at is not null then raise exception 'already_finished'; end if;
  select state into st from wager_private.attempt_state where match_id = m.id and user_id = uid for update;
  select content into c from wager_private.match_secrets where match_id = m.id;

  if m.game_id = 'math' and p_action = 'answer' then res := wager_private.step_math(c, st, a.started_at, coalesce(p_data, '{}'));
  elsif m.game_id = 'pattern' and p_action = 'answer' then res := wager_private.step_pattern(c, st, a.started_at, coalesce(p_data, '{}'));
  elsif m.game_id = 'memory' and p_action = 'round' then res := wager_private.step_memory(c, st, a.started_at, coalesce(p_data, '{}'));
  else raise exception 'invalid_action';
  end if;

  update wager_private.attempt_state set state = res -> 'state' where match_id = m.id and user_id = uid;
  return res - 'state';
end $$;

create or replace function public.finish_attempt(p_match uuid, p_payload jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public, wager_private, pg_temp as $$
declare
  uid uuid := wager_private.require_user(); m public.matches; a public.match_attempts; c jsonb; st jsonb;
  res jsonb; sc int; det jsonb; prev_best int;
begin
  perform wager_private.rate_limit(uid, 'finish', 30, 60);
  select * into m from public.matches where id = p_match for update;
  if not found or uid not in (m.player1, coalesce(m.player2, m.player1)) then raise exception 'match_not_found'; end if;
  select * into a from public.match_attempts where match_id = m.id and user_id = uid for update;
  if not found then raise exception 'not_started'; end if;
  if a.finished_at is not null then
    -- idempotent: return the recorded result
    return jsonb_build_object('score', a.score, 'details', a.details, 'headline', wager_private.headline(m.game_id, a.details), 'match_status', m.status, 'duplicate', true);
  end if;
  if m.status <> 'active' then raise exception 'match_closed'; end if;

  select state into st from wager_private.attempt_state where match_id = m.id and user_id = uid;
  select content into c from wager_private.match_secrets where match_id = m.id;
  res := wager_private.score_attempt(m.game_id, c, st, coalesce(p_payload, '{}'), extract(epoch from now() - a.started_at) * 1000);
  sc := (res ->> 'score')::int; det := res -> 'details';
  select highest_score into prev_best from public.player_stats where user_id = uid and game_id = m.game_id;

  update public.match_attempts set finished_at = now(), score = sc, details = det where match_id = m.id and user_id = uid;

  if m.mode = 'practice' then
    update public.matches set status = 'completed', ended_at = now(), player1_score = sc, result_reason = 'practice' where id = m.id;
    insert into public.player_stats (user_id, game_id, runs, total_score, highest_score) values (uid, m.game_id, 1, sc, sc)
    on conflict (user_id, game_id) do update set runs = player_stats.runs + 1, total_score = player_stats.total_score + sc,
      highest_score = greatest(player_stats.highest_score, sc), updated_at = now();
    update public.users set xp = xp + 6 + sc / 14, last_active_at = now() where id = uid;
    perform wager_private.grant_achievements(uid);
  else
    perform wager_private.finalize_match(m.id, false);
  end if;

  select status into m.status from public.matches where id = m.id;
  return jsonb_build_object('score', sc, 'details', det, 'headline', wager_private.headline(m.game_id, det),
    'previous_best', coalesce(prev_best, 0), 'match_status', m.status);
end $$;

create or replace function public.get_match(p_match uuid) returns jsonb
language plpgsql security definer set search_path = public, wager_private, pg_temp as $$
declare
  uid uuid := wager_private.require_user(); m public.matches; opp uuid;
  am public.match_attempts; ao public.match_attempts; me jsonb; op jsonb; ch jsonb; closed boolean;
begin
  select * into m from public.matches where id = p_match;
  if not found or uid not in (m.player1, coalesce(m.player2, m.player1)) then raise exception 'match_not_found'; end if;
  if m.status = 'active' and m.ends_at < now() then
    if m.mode = 'practice' then
      update public.matches set status = 'abandoned', ended_at = now(), result_reason = 'unfinished' where id = m.id;
    else
      perform wager_private.finalize_match(m.id, true);
    end if;
    select * into m from public.matches where id = p_match;
  end if;
  closed := m.status <> 'active';
  opp := case when uid = m.player1 then m.player2 else m.player1 end;
  select * into am from public.match_attempts where match_id = m.id and user_id = uid;
  select * into ao from public.match_attempts where match_id = m.id and user_id = opp;
  select jsonb_build_object('id', u.id, 'username', u.username, 'avatar_url', u.avatar_url, 'avatar_hue', u.avatar_hue,
           'rating', u.rating, 'country', u.country,
           'started', am.started_at is not null, 'finished', am.finished_at is not null, 'score', am.score, 'details', am.details)
    into me from public.users u where u.id = uid;
  if opp is not null then
    select jsonb_build_object('id', u.id, 'username', u.username, 'avatar_url', u.avatar_url, 'avatar_hue', u.avatar_hue,
             'rating', u.rating, 'country', u.country,
             'started', ao.started_at is not null, 'finished', ao.finished_at is not null,
             'score', case when closed then ao.score end, 'details', case when closed then ao.details end)
      into op from public.users u where u.id = opp;
  end if;
  if m.challenge_id is not null then
    select jsonb_build_object('id', id, 'title', title, 'stake', stake, 'description', description) into ch from public.challenges where id = m.challenge_id;
  end if;
  return jsonb_build_object(
    'id', m.id, 'game_id', m.game_id, 'mode', m.mode, 'difficulty', m.difficulty, 'status', m.status,
    'created_at', m.created_at, 'start_at', m.start_at, 'ends_at', m.ends_at, 'ended_at', m.ended_at,
    'server_now', now(), 'challenge', ch, 'me', me, 'opponent', op,
    'result', case when m.status = 'completed' then jsonb_build_object(
      'winner', m.winner, 'reason', m.result_reason,
      'my_score', case when uid = m.player1 then m.player1_score else m.player2_score end,
      'opp_score', case when uid = m.player1 then m.player2_score else m.player1_score end,
      'my_delta', case when uid = m.player1 then m.player1_rating_delta else m.player2_rating_delta end,
      'opp_delta', case when uid = m.player1 then m.player2_rating_delta else m.player1_rating_delta end) end);
end $$;

-- Matchmaking -----------------------------------------------------------

create or replace function public.join_queue(p_game text) returns jsonb
language plpgsql security definer set search_path = public, wager_private, pg_temp as $$
declare uid uuid := wager_private.require_user(); mid uuid; r int;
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
  insert into wager_private.matchmaking_queue (user_id, game_id, rating) values (uid, p_game, r)
  on conflict (user_id) do update set game_id = excluded.game_id, rating = excluded.rating,
    joined_at = now(), heartbeat_at = now(), match_id = null;
  return jsonb_build_object('status', 'queued',
    'queue_size', (select count(*) from wager_private.matchmaking_queue where game_id = p_game and match_id is null));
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
  return jsonb_build_object('status', 'waiting', 'game_id', q.game_id, 'since', q.joined_at, 'server_now', now(),
    'queue_size', (select count(*) from wager_private.matchmaking_queue where game_id = q.game_id and match_id is null));
end $$;

create or replace function public.leave_queue() returns void
language sql security definer set search_path = public, pg_temp as $$
  delete from wager_private.matchmaking_queue where user_id = wager_private.require_user() and match_id is null;
$$;

-- Challenges -------------------------------------------------------------

create or replace function public.create_challenge(p_game text, p_title text, p_description text, p_visibility text,
  p_difficulty int, p_stake int, p_hours int) returns uuid
language plpgsql security definer set search_path = public, wager_private, pg_temp as $$
declare uid uuid := wager_private.require_user(); cid uuid; t text := btrim(coalesce(p_title, '')); d text := btrim(coalesce(p_description, ''));
begin
  perform wager_private.rate_limit(uid, 'create_challenge', 10, 3600);
  if not exists (select 1 from public.games where id = p_game and is_active) then raise exception 'game_unavailable'; end if;
  if char_length(t) not between 3 and 48 or char_length(d) > 160 or p_visibility not in ('public','private')
     or p_difficulty not between 1 and 3 or p_stake not between 0 and 2500 or p_hours not in (1, 6, 24, 72) then
    raise exception 'invalid_input';
  end if;
  if (select count(*) from public.challenges where creator_id = uid and status = 'open') >= 5 then raise exception 'too_many_open_challenges'; end if;
  insert into public.challenges (creator_id, game_id, title, description, visibility, difficulty, stake, expires_at)
  values (uid, p_game, t, d, p_visibility, p_difficulty, p_stake, now() + make_interval(hours => p_hours)) returning id into cid;
  perform wager_private.add_points(uid, -p_stake, 'Escrow: ' || t);
  perform wager_private.grant_achievements(uid);
  return cid;
end $$;

create or replace function public.cancel_challenge(p_challenge uuid) returns void
language plpgsql security definer set search_path = public, wager_private, pg_temp as $$
declare uid uuid := wager_private.require_user(); ch public.challenges;
begin
  select * into ch from public.challenges where id = p_challenge for update;
  if not found or ch.creator_id <> uid then raise exception 'challenge_not_found'; end if;
  if ch.status <> 'open' then raise exception 'challenge_unavailable'; end if;
  update public.challenges set status = 'cancelled' where id = ch.id;
  perform wager_private.add_points(uid, ch.stake, 'Refund (cancelled): ' || ch.title);
end $$;

create or replace function public.accept_challenge(p_challenge uuid) returns uuid
language plpgsql security definer set search_path = public, wager_private, pg_temp as $$
declare uid uuid := wager_private.require_user(); ch public.challenges; mid uuid; uname text;
begin
  perform wager_private.rate_limit(uid, 'accept_challenge', 20, 60);
  select * into ch from public.challenges where id = p_challenge for update;   -- serializes concurrent accepts
  if not found then raise exception 'challenge_not_found'; end if;
  if ch.creator_id = uid then raise exception 'own_challenge'; end if;
  if ch.status <> 'open' or ch.expires_at < now() then raise exception 'challenge_unavailable'; end if;
  perform wager_private.add_points(uid, -ch.stake, 'Entry: ' || ch.title);
  mid := wager_private.create_match(ch.game_id, 'challenge', ch.difficulty, ch.creator_id, uid, now(), now() + interval '24 hours', ch.id);
  update public.challenges set status = 'matched', opponent_id = uid, accepted_at = now(), match_id = mid where id = ch.id;
  select username into uname from public.users where id = uid;
  perform wager_private.notify(ch.creator_id, 'challenge', uname || ' accepted your challenge "' || ch.title || '". Play your turn within 24 hours.', '#/match/' || mid);
  return mid;
end $$;

create or replace function wager_private.challenge_json(ch public.challenges, uid uuid) returns jsonb
language sql stable as $$
  select to_jsonb(ch) || jsonb_build_object(
    'creator', (select jsonb_build_object('id', u.id, 'username', u.username, 'avatar_url', u.avatar_url, 'avatar_hue', u.avatar_hue, 'rating', u.rating) from public.users u where u.id = ch.creator_id),
    'opponent', (select jsonb_build_object('id', u.id, 'username', u.username, 'avatar_url', u.avatar_url, 'avatar_hue', u.avatar_hue, 'rating', u.rating) from public.users u where u.id = ch.opponent_id),
    'match', (select jsonb_build_object('status', m.status, 'winner', m.winner,
                'my_score', case when uid = m.player1 then m.player1_score when uid = m.player2 then m.player2_score end,
                'opp_score', case when uid = m.player1 then m.player2_score when uid = m.player2 then m.player1_score end,
                'my_finished', exists (select 1 from public.match_attempts a where a.match_id = m.id and a.user_id = uid and a.finished_at is not null),
                'ends_at', m.ends_at)
              from public.matches m where m.id = ch.match_id),
    'is_mine', ch.creator_id = uid);
$$;

create or replace function public.list_challenges(p_scope text, p_game text default null) returns jsonb
language plpgsql security definer set search_path = public, wager_private, pg_temp as $$
declare uid uuid := wager_private.require_user();
begin
  perform wager_private.sweep();
  if p_scope = 'mine' then
    return coalesce((select jsonb_agg(wager_private.challenge_json(c, uid) order by c.created_at desc)
      from (select * from public.challenges where (creator_id = uid or opponent_id = uid)
              and (p_game is null or game_id = p_game) order by created_at desc limit 60) c), '[]'::jsonb);
  end if;
  return coalesce((select jsonb_agg(wager_private.challenge_json(c, uid) order by c.created_at desc)
    from (select * from public.challenges where status = 'open' and visibility = 'public' and expires_at > now()
            and (p_game is null or game_id = p_game) order by created_at desc limit 60) c), '[]'::jsonb);
end $$;

create or replace function public.get_challenge(p_challenge uuid) returns jsonb
language plpgsql security definer set search_path = public, wager_private, pg_temp as $$
declare uid uuid := wager_private.require_user(); ch public.challenges;
begin
  select * into ch from public.challenges where id = p_challenge;
  if not found then raise exception 'challenge_not_found'; end if;
  return wager_private.challenge_json(ch, uid);
end $$;

-- Read APIs (also available to signed-out visitors) ----------------------

create or replace function public.get_dashboard() returns jsonb
language plpgsql security definer set search_path = public, wager_private, pg_temp as $$
begin
  if random() < 0.25 then perform wager_private.sweep(); end if;
  return jsonb_build_object(
    'online', (select count(*) from public.users where last_active_at > now() - interval '3 minutes'),
    'total_players', (select count(*) from public.users),
    'active_matches', (select count(*) from public.matches where status = 'active' and mode <> 'practice' and ends_at > now()),
    'matches_today', (select count(*) from public.matches where status = 'completed' and mode <> 'practice' and ended_at >= date_trunc('day', now())),
    'open_challenges', (select count(*) from public.challenges where status = 'open' and visibility = 'public' and expires_at > now()),
    'live', coalesce((select jsonb_agg(x) from (
        select m.id, m.game_id, m.mode, m.created_at,
          jsonb_build_object('username', u1.username, 'avatar_url', u1.avatar_url, 'avatar_hue', u1.avatar_hue) as p1,
          jsonb_build_object('username', u2.username, 'avatar_url', u2.avatar_url, 'avatar_hue', u2.avatar_hue) as p2
        from public.matches m join public.users u1 on u1.id = m.player1 join public.users u2 on u2.id = m.player2
        where m.status = 'active' and m.mode <> 'practice' and m.ends_at > now()
        order by m.created_at desc limit 6) x), '[]'::jsonb),
    'recent', coalesce((select jsonb_agg(x) from (
        select m.id, m.game_id, m.mode, m.ended_at, m.player1_score as s1, m.player2_score as s2,
          (m.winner = m.player1) as p1_won, (m.winner = m.player2) as p2_won,
          jsonb_build_object('username', u1.username, 'avatar_url', u1.avatar_url, 'avatar_hue', u1.avatar_hue) as p1,
          jsonb_build_object('username', u2.username, 'avatar_url', u2.avatar_url, 'avatar_hue', u2.avatar_hue) as p2
        from public.matches m join public.users u1 on u1.id = m.player1 join public.users u2 on u2.id = m.player2
        where m.status = 'completed' and m.mode <> 'practice'
        order by m.ended_at desc limit 8) x), '[]'::jsonb),
    'popular', coalesce((select jsonb_agg(x) from (
        select game_id, count(*) as plays, count(*) filter (where mode <> 'practice') as matches
        from public.matches where created_at > now() - interval '7 days' and status in ('completed', 'active')
        group by game_id order by count(*) desc) x), '[]'::jsonb),
    'top_players', coalesce((select jsonb_agg(x) from (
        select id, username, avatar_url, avatar_hue, country, rating, wins, games_played
        from public.users where games_played > 0 order by rating desc, wins desc limit 5) x), '[]'::jsonb),
    'challenges', coalesce((select jsonb_agg(wager_private.challenge_json(c, auth.uid())) from (
        select * from public.challenges where status = 'open' and visibility = 'public' and expires_at > now()
        order by created_at desc limit 3) c), '[]'::jsonb),
    'server_now', now());
end $$;

-- p_board: 'global' | <game id>;  p_period: 'all' | 'week' | 'month';  p_country: ISO-2 or null
create or replace function public.get_leaderboard(p_board text, p_period text default 'all', p_country text default null) returns jsonb
language plpgsql security definer set search_path = public, wager_private, pg_temp as $$
declare uid uuid := auth.uid(); since timestamptz; rows jsonb;
begin
  if p_period not in ('all', 'week', 'month') then raise exception 'invalid_input'; end if;
  since := case p_period when 'week' then date_trunc('week', now()) when 'month' then date_trunc('month', now()) end;

  if p_board = 'global' and p_period = 'all' then
    with base as (
      select u.id, u.username, u.avatar_url, u.avatar_hue, u.country, u.rating as value, u.rating, u.games_played, u.wins,
             case when u.games_played > 0 then round(100.0 * u.wins / u.games_played) else 0 end as win_pct
      from public.users u where u.games_played > 0 and (p_country is null or u.country = p_country)),
    ranked as (select *, row_number() over (order by value desc, wins desc, id) as rank from base)
    select coalesce(jsonb_agg(to_jsonb(r) || jsonb_build_object('is_me', r.id = uid) order by r.rank), '[]'::jsonb) into rows
    from ranked r where r.rank <= 100 or r.id = uid;

  elsif p_board = 'global' then
    with per as (
      select p.uid, sum(p.delta) as gain, count(*) as played, sum(p.won) as wins from (
        select m.player1 as uid, m.player1_rating_delta as delta, (m.winner = m.player1)::int as won from public.matches m
         where m.status = 'completed' and m.mode <> 'practice' and m.ended_at >= since
        union all
        select m.player2, m.player2_rating_delta, (m.winner = m.player2)::int from public.matches m
         where m.status = 'completed' and m.mode <> 'practice' and m.ended_at >= since) p
      group by p.uid),
    base as (
      select u.id, u.username, u.avatar_url, u.avatar_hue, u.country, per.gain as value, u.rating, per.played as games_played, per.wins,
             round(100.0 * per.wins / per.played) as win_pct
      from per join public.users u on u.id = per.uid where (p_country is null or u.country = p_country)),
    ranked as (select *, row_number() over (order by value desc, wins desc, id) as rank from base)
    select coalesce(jsonb_agg(to_jsonb(r) || jsonb_build_object('is_me', r.id = uid) order by r.rank), '[]'::jsonb) into rows
    from ranked r where r.rank <= 100 or r.id = uid;

  else
    if not exists (select 1 from public.games where id = p_board) then raise exception 'invalid_input'; end if;
    if p_period = 'all' then
      with base as (
        select u.id, u.username, u.avatar_url, u.avatar_hue, u.country, s.highest_score as value, s.rating, s.games_played, s.wins, s.win_percentage as win_pct
        from public.player_stats s join public.users u on u.id = s.user_id
        where s.game_id = p_board and s.runs > 0 and (p_country is null or u.country = p_country)),
      ranked as (select *, row_number() over (order by value desc, rating desc, id) as rank from base)
      select coalesce(jsonb_agg(to_jsonb(r) || jsonb_build_object('is_me', r.id = uid) order by r.rank), '[]'::jsonb) into rows
      from ranked r where r.rank <= 100 or r.id = uid;
    else
      with best as (
        select a.user_id, max(a.score) as value, count(*) as runs
        from public.match_attempts a join public.matches m on m.id = a.match_id
        where m.game_id = p_board and a.finished_at >= since and a.score is not null and not (coalesce(a.details, '{}') ? 'flag')
        group by a.user_id),
      base as (
        select u.id, u.username, u.avatar_url, u.avatar_hue, u.country, b.value, coalesce(s.rating, 1200) as rating,
               b.runs as games_played, coalesce(s.wins, 0) as wins, coalesce(s.win_percentage, 0) as win_pct
        from best b join public.users u on u.id = b.user_id
        left join public.player_stats s on s.user_id = b.user_id and s.game_id = p_board
        where (p_country is null or u.country = p_country)),
      ranked as (select *, row_number() over (order by value desc, rating desc, id) as rank from base)
      select coalesce(jsonb_agg(to_jsonb(r) || jsonb_build_object('is_me', r.id = uid) order by r.rank), '[]'::jsonb) into rows
      from ranked r where r.rank <= 100 or r.id = uid;
    end if;
  end if;
  return rows;
end $$;

create or replace function public.get_profile(p_user uuid default null) returns jsonb
language plpgsql security definer set search_path = public, wager_private, pg_temp as $$
declare uid uuid := coalesce(p_user, wager_private.require_user()); u public.users; self boolean;
begin
  select * into u from public.users where id = uid;
  if not found then raise exception 'profile_not_found'; end if;
  self := uid = auth.uid();
  return jsonb_build_object(
    'user', jsonb_build_object('id', u.id, 'username', u.username, 'avatar_url', u.avatar_url, 'avatar_hue', u.avatar_hue,
      'country', u.country, 'created_at', u.created_at, 'last_active_at', u.last_active_at, 'games_played', u.games_played,
      'wins', u.wins, 'losses', u.losses, 'draws', u.draws, 'rating', u.rating, 'xp', u.xp,
      'current_streak', u.current_streak, 'best_streak', u.best_streak,
      'points', case when self then u.points end, 'email', case when self then u.email end),
    'is_self', self,
    'rank', case when u.games_played > 0 then (select count(*) + 1 from public.users where games_played > 0 and rating > u.rating) end,
    'stats', coalesce((select jsonb_agg(to_jsonb(s) - 'user_id' order by g.sort_order) from public.player_stats s join public.games g on g.id = s.game_id where s.user_id = uid), '[]'::jsonb),
    'achievements', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'unlocked_at', unlocked_at)) from public.achievements where user_id = uid), '[]'::jsonb),
    'trend', coalesce((select jsonb_agg(score order by finished_at) from (
        select a.score, a.finished_at from public.match_attempts a where a.user_id = uid and a.finished_at is not null
        order by a.finished_at desc limit 20) t), '[]'::jsonb),
    'transactions', case when self then coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at desc) from (
        select delta, reason, created_at from public.point_transactions where user_id = uid order by created_at desc limit 6) t), '[]'::jsonb) end);
end $$;

-- p_mode: null | practice | ranked | challenge;  p_result: null | win | loss | draw
create or replace function public.get_history(p_game text default null, p_mode text default null, p_result text default null,
  p_limit int default 50, p_offset int default 0) returns jsonb
language plpgsql security definer set search_path = public, wager_private, pg_temp as $$
declare uid uuid := wager_private.require_user();
begin
  return coalesce((select jsonb_agg(x order by x.ts desc) from (
    select m.id, m.game_id, m.mode, m.status, m.difficulty, coalesce(m.ended_at, m.created_at) as ts,
      case when uid = m.player1 then m.player1_score else m.player2_score end as my_score,
      case when uid = m.player1 then m.player2_score else m.player1_score end as opp_score,
      case when uid = m.player1 then m.player1_rating_delta else m.player2_rating_delta end as rating_delta,
      case when m.mode = 'practice' then 'practice' when m.status <> 'completed' then m.status
           when m.winner is null then 'draw' when m.winner = uid then 'win' else 'loss' end as result,
      m.result_reason as reason,
      (select jsonb_build_object('id', u.id, 'username', u.username, 'avatar_url', u.avatar_url, 'avatar_hue', u.avatar_hue)
         from public.users u where u.id = case when uid = m.player1 then m.player2 else m.player1 end) as opponent,
      (select c.title from public.challenges c where c.id = m.challenge_id) as challenge_title,
      (select c.stake from public.challenges c where c.id = m.challenge_id) as stake
    from public.matches m
    where uid in (m.player1, m.player2) and m.status <> 'cancelled'
      and (p_game is null or m.game_id = p_game) and (p_mode is null or m.mode = p_mode)
      and (m.status <> 'active' or m.mode <> 'practice')
    order by coalesce(m.ended_at, m.created_at) desc
    limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0)) x
    where p_result is null or x.result = p_result), '[]'::jsonb);
end $$;

-- ---------------------------------------------------------------------
-- Row Level Security & privileges
-- ---------------------------------------------------------------------

alter table public.users              enable row level security;
alter table public.games              enable row level security;
alter table public.matches            enable row level security;
alter table public.match_attempts     enable row level security;
alter table public.player_stats       enable row level security;
alter table public.challenges         enable row level security;
alter table public.achievements       enable row level security;
alter table public.notifications      enable row level security;
alter table public.point_transactions enable row level security;
alter table wager_private.match_secrets     enable row level security;
alter table wager_private.attempt_state     enable row level security;
alter table wager_private.matchmaking_queue enable row level security;
alter table wager_private.rate_limits       enable row level security;
alter table wager_private.typing_passages   enable row level security;

-- Start from nothing, then grant exactly what the client needs.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all tables in schema wager_private from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- users: public profile columns readable by everyone; email/points only via get_my_profile/get_profile.
grant select (id, username, avatar_url, avatar_hue, country, created_at, last_active_at, games_played, wins, losses, draws,
              rating, xp, current_streak, best_streak) on public.users to anon, authenticated;
grant update (username, avatar_url, avatar_hue, country, onboarded) on public.users to authenticated;
drop policy if exists users_read on public.users;
create policy users_read on public.users for select using (true);
drop policy if exists users_update_own on public.users;
create policy users_update_own on public.users for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

grant select on public.games to anon, authenticated;
drop policy if exists games_read on public.games;
create policy games_read on public.games for select using (true);

grant select on public.matches to authenticated;
drop policy if exists matches_read on public.matches;
create policy matches_read on public.matches for select to authenticated
  using (auth.uid() in (player1, player2) or status = 'completed');

grant select on public.match_attempts to authenticated;
drop policy if exists attempts_read on public.match_attempts;
create policy attempts_read on public.match_attempts for select to authenticated
  using (user_id = auth.uid() or exists (select 1 from public.matches m where m.id = match_id and m.status <> 'active'));

grant select on public.player_stats to anon, authenticated;
drop policy if exists stats_read on public.player_stats;
create policy stats_read on public.player_stats for select using (true);

grant select on public.challenges to authenticated;
drop policy if exists challenges_read on public.challenges;
create policy challenges_read on public.challenges for select to authenticated
  using (visibility = 'public' or creator_id = auth.uid() or opponent_id = auth.uid());

grant select on public.achievements to anon, authenticated;
drop policy if exists achievements_read on public.achievements;
create policy achievements_read on public.achievements for select using (true);

grant select on public.notifications to authenticated;
drop policy if exists notifications_read on public.notifications;
create policy notifications_read on public.notifications for select to authenticated using (user_id = auth.uid());

grant select on public.point_transactions to authenticated;
drop policy if exists tx_read on public.point_transactions;
create policy tx_read on public.point_transactions for select to authenticated using (user_id = auth.uid());

-- Functions: nothing is executable unless granted below.
revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema wager_private from public, anon, authenticated;

grant execute on function public.get_dashboard() to anon, authenticated;
grant execute on function public.get_leaderboard(text, text, text) to anon, authenticated;
grant execute on function public.get_profile(uuid) to anon, authenticated;
grant execute on function
  public.get_my_profile(), public.touch(), public.claim_daily_bonus(), public.get_notifications(), public.mark_notifications_read(),
  public.start_practice(text, int), public.begin_attempt(uuid), public.attempt_action(uuid, text, jsonb), public.finish_attempt(uuid, jsonb),
  public.get_match(uuid), public.join_queue(text), public.queue_status(), public.leave_queue(),
  public.create_challenge(text, text, text, text, int, int, int), public.cancel_challenge(uuid), public.accept_challenge(uuid),
  public.list_challenges(text, text), public.get_challenge(uuid), public.get_history(text, text, text, int, int)
to authenticated;

-- ---------------------------------------------------------------------
-- Storage: user-uploaded profile pictures (bucket "avatars")
-- Files must live under a folder named after the uploader's user id.
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('avatars', 'avatars', true, 2097152, array['image/png','image/jpeg','image/webp','image/gif'])
    on conflict (id) do nothing;
    execute 'drop policy if exists "wager avatars read" on storage.objects';
    execute 'drop policy if exists "wager avatars insert" on storage.objects';
    execute 'drop policy if exists "wager avatars update" on storage.objects';
    execute 'drop policy if exists "wager avatars delete" on storage.objects';
    execute $p$create policy "wager avatars read" on storage.objects for select using (bucket_id = 'avatars')$p$;
    execute $p$create policy "wager avatars insert" on storage.objects for insert to authenticated
      with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)$p$;
    execute $p$create policy "wager avatars update" on storage.objects for update to authenticated
      using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)$p$;
    execute $p$create policy "wager avatars delete" on storage.objects for delete to authenticated
      using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)$p$;
  end if;
end $$;

-- Optional: if the pg_cron extension is enabled, sweep overdue matches every minute.
-- select cron.schedule('wager-sweep', '* * * * *', $$select wager_private.sweep()$$);
