-- =====================================================================
-- WAGER — server-side challenge generation and scoring
-- Everything here lives in wager_private and is only callable by the
-- SECURITY DEFINER API functions in 0003.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Content generators (run once per match; both players share the result)
-- ---------------------------------------------------------------------

create or replace function wager_private.gen_reaction(d int) returns jsonb
language plpgsql volatile as $$
declare rounds jsonb := '[]'::jsonb; i int; dec int;
begin
  for i in 1..5 loop
    if d = 3 and random() < 0.5 then
      dec := wager_private.rnd(600, 1700);
      rounds := rounds || jsonb_build_array(jsonb_build_object('delay', dec + 650 + wager_private.rnd(700, 1700), 'decoy_at', dec));
    else
      rounds := rounds || jsonb_build_array(jsonb_build_object('delay', wager_private.rnd(1300, 3800), 'decoy_at', null));
    end if;
  end loop;
  return jsonb_build_object('rounds', rounds);
end $$;

create or replace function wager_private.gen_memory(d int) returns jsonb
language plpgsql volatile as $$
declare
  pool jsonb;
  seqs jsonb := '[]'::jsonb;
  tries jsonb;
  s jsonb;
  n int; len int; k int; i int; idx int; prev int;
begin
  pool := case d
    when 1 then '["1","2","3","4","5","6","7","8","9"]'::jsonb
    when 2 then '["circle","square","triangle","diamond","hexagon","star","plus","ring","bolt"]'::jsonb
    else '["1","2","3","4","5","6","circle","square","triangle","diamond","hexagon","star"]'::jsonb end;
  n := jsonb_array_length(pool);
  for len in 3..12 loop
    tries := '[]'::jsonb;
    for k in 1..3 loop
      s := '[]'::jsonb; prev := -1;
      for i in 1..len loop
        idx := floor(random() * n)::int;
        if idx = prev and random() < 0.7 then idx := (idx + 1 + floor(random() * (n - 1))::int) % n; end if;
        s := s || jsonb_build_array(pool -> idx);
        prev := idx;
      end loop;
      tries := tries || jsonb_build_array(s);
    end loop;
    seqs := seqs || jsonb_build_array(tries);
  end loop;
  return jsonb_build_object('pool', pool, 'show_ms', case d when 1 then 850 when 2 then 760 else 620 end, 'seqs', seqs);
end $$;

create or replace function wager_private.gen_math(d int) returns jsonb
language plpgsql volatile as $$
declare
  probs jsonb := '[]'::jsonb;
  ops text[];
  op text; a int; b int; ans int; r int; i int;
begin
  ops := case d when 1 then array['+','−'] when 2 then array['+','−','×'] else array['+','−','×','÷'] end;
  r := case d when 1 then 20 when 2 then 60 else 150 end;
  for i in 0..119 loop
    op := ops[1 + floor(random() * array_length(ops, 1))::int];
    if op = '+' then a := wager_private.rnd(2, r); b := wager_private.rnd(2, r); ans := a + b;
    elsif op = '−' then a := wager_private.rnd(5, r); b := wager_private.rnd(1, a - 1); ans := a - b;
    elsif op = '×' then a := wager_private.rnd(2, case when d = 3 then 19 else 12 end); b := wager_private.rnd(2, case when d = 3 then 15 else 12 end); ans := a * b;
    else b := wager_private.rnd(2, 13); ans := wager_private.rnd(2, 14); a := b * ans;
    end if;
    probs := probs || jsonb_build_array(jsonb_build_object('a', a, 'op', op, 'b', b, 'ans', ans));
  end loop;
  return jsonb_build_object('problems', probs, 'duration_s', 60);
end $$;

create or replace function wager_private.gen_typing(d int) returns jsonb
language plpgsql volatile as $$
declare t text;
begin
  select body into t from wager_private.typing_passages
   where difficulty = case when d = 3 then 3 else 2 end order by random() limit 1;
  if d = 1 then
    t := regexp_replace(array_to_string((string_to_array(t, ' '))[1:20], ' '), '[,;.]$', '') || '.';
  end if;
  return jsonb_build_object('text', t, 'limit_s', 120);
end $$;

-- Pattern puzzles -------------------------------------------------------

create or replace function wager_private.pz_finish(p_prompt text, p_tiles jsonb, p_correct jsonb, p_dis jsonb) returns jsonb
language plpgsql volatile as $$
declare opts jsonb; idx int;
begin
  opts := wager_private.jshuffle(jsonb_build_array(p_correct) || p_dis);
  select (o.ord - 1)::int into idx from jsonb_array_elements(opts) with ordinality as o(v, ord) where o.v = p_correct limit 1;
  return jsonb_build_object('prompt', p_prompt, 'tiles', p_tiles, 'opts', opts, 'ans', idx);
end $$;

create or replace function wager_private.pz_numeric(d int) returns jsonb
language plpgsql volatile as $$
declare
  types text[]; t text; seq int[] := '{}'; a int; s int; r int; x int; y int; i int; ans int;
  dis jsonb := '[]'::jsonb; cand int; guard int := 0; spread int; tiles jsonb := '[]'::jsonb;
begin
  types := case d when 1 then array['arith'] when 2 then array['arith','geo','alt','growing'] else array['geo','alt','growing','squares','fib'] end;
  t := types[1 + floor(random() * array_length(types, 1))::int];
  if t = 'arith' then
    a := wager_private.rnd(1, 20); s := wager_private.rnd(2, case when d = 1 then 5 else 12 end);
    if d > 1 and random() < 0.2 then s := -s; a := a + 60; end if;
    for i in 0..5 loop seq := seq || (a + s * i); end loop;
  elsif t = 'geo' then
    a := wager_private.rnd(1, 4); r := case when random() < 0.5 then 2 else 3 end;
    for i in 0..5 loop seq := seq || (a * power(r, i))::int; end loop;
  elsif t = 'alt' then
    a := wager_private.rnd(2, 15); x := wager_private.rnd(2, 9); y := wager_private.rnd(1, 6) * case when random() < 0.5 then -1 else 1 end;
    seq := array[a];
    for i in 1..5 loop seq := seq || (seq[i] + case when i % 2 = 1 then x else y end); end loop;
  elsif t = 'growing' then
    a := wager_private.rnd(1, 10); s := wager_private.rnd(1, 3); seq := array[a];
    for i in 1..5 loop seq := seq || (seq[i] + s + (i - 1)); end loop;
  elsif t = 'squares' then
    a := wager_private.rnd(1, 5);
    for i in 0..5 loop seq := seq || ((i + a) * (i + a)); end loop;
  else
    a := wager_private.rnd(1, 4); x := wager_private.rnd(a, a + 4); seq := array[a, x];
    for i in 3..6 loop seq := seq || (seq[i - 1] + seq[i - 2]); end loop;
  end if;
  ans := seq[6];
  spread := greatest(3, round(abs(ans) * 0.25)::int);
  while jsonb_array_length(dis) < 3 and guard < 200 loop
    guard := guard + 1;
    cand := ans + (case when random() < 0.5 then -1 else 1 end) * wager_private.rnd(1, spread);
    if cand <> ans and not (dis @> jsonb_build_array(jsonb_build_object('t', 'num', 'v', cand))) then
      dis := dis || jsonb_build_array(jsonb_build_object('t', 'num', 'v', cand));
    end if;
  end loop;
  for i in 1..5 loop tiles := tiles || jsonb_build_array(jsonb_build_object('t', 'num', 'v', seq[i])); end loop;
  return wager_private.pz_finish('Which number comes next?', tiles, jsonb_build_object('t', 'num', 'v', ans), dis);
end $$;

create or replace function wager_private.pz_shape(d int) returns jsonb
language plpgsql volatile as $$
declare
  shapes jsonb := '["circle","square","triangle","diamond","hexagon"]'::jsonb;
  cols jsonb := '["#B6F34A","#A78BFA","#2DD4BF","#FB7185","#E2B857"]'::jsonb;
  sh jsonb; ch jsonb; ss jsonb := '[]'::jsonb; cs jsonb := '[]'::jsonb;
  sp int; cp int; off int; i int; tiles jsonb := '[]'::jsonb; ans jsonb; dis jsonb := '[]'::jsonb; cand jsonb; guard int := 0;
begin
  sp := case when d = 1 then 2 else wager_private.rnd(2, 3) end;
  cp := case when d = 3 then wager_private.rnd(2, 3) when d = 1 then 1 else 2 end;
  sh := wager_private.jshuffle(shapes); ch := wager_private.jshuffle(cols);
  for i in 0..sp - 1 loop ss := ss || jsonb_build_array(sh -> i); end loop;
  for i in 0..cp - 1 loop cs := cs || jsonb_build_array(ch -> i); end loop;
  off := wager_private.rnd(0, 5);
  for i in 0..4 loop
    tiles := tiles || jsonb_build_array(jsonb_build_object('t', 'shape', 's', ss -> ((i + off) % sp), 'c', cs -> ((i + off) % cp)));
  end loop;
  ans := jsonb_build_object('t', 'shape', 's', ss -> ((5 + off) % sp), 'c', cs -> ((5 + off) % cp));
  while jsonb_array_length(dis) < 3 and guard < 200 loop
    guard := guard + 1;
    cand := jsonb_build_object('t', 'shape',
      's', case when random() < 0.6 then wager_private.jpick(shapes) else ans -> 's' end,
      'c', case when random() < 0.6 then wager_private.jpick(cols) else ans -> 'c' end);
    if cand <> ans and not (dis @> jsonb_build_array(cand)) then dis := dis || jsonb_build_array(cand); end if;
  end loop;
  return wager_private.pz_finish('Which shape continues the pattern?', tiles, ans, dis);
end $$;

create or replace function wager_private.pz_rotation(d int) returns jsonb
language plpgsql volatile as $$
declare
  step int; base int; c jsonb; i int; tiles jsonb := '[]'::jsonb; ans jsonb; dis jsonb := '[]'::jsonb; cand jsonb; guard int := 0;
begin
  step := case when d = 1 then 90 else (array[45, 90, 135])[wager_private.rnd(1, 3)] end;
  base := (array[0, 45, 90])[wager_private.rnd(1, 3)];
  c := wager_private.jpick('["#B6F34A","#A78BFA","#2DD4BF","#FB7185","#E2B857"]'::jsonb);
  for i in 0..4 loop tiles := tiles || jsonb_build_array(jsonb_build_object('t', 'arrow', 'r', (base + step * i) % 360, 'c', c)); end loop;
  ans := jsonb_build_object('t', 'arrow', 'r', (base + step * 5) % 360, 'c', c);
  while jsonb_array_length(dis) < 3 and guard < 200 loop
    guard := guard + 1;
    cand := jsonb_build_object('t', 'arrow', 'r', 45 * wager_private.rnd(0, 7), 'c', c);
    if cand <> ans and not (dis @> jsonb_build_array(cand)) then dis := dis || jsonb_build_array(cand); end if;
  end loop;
  return wager_private.pz_finish('How will the arrow be rotated next?', tiles, ans, dis);
end $$;

create or replace function wager_private.pz_count(d int) returns jsonb
language plpgsql volatile as $$
declare
  s int; a int; c jsonb; i int; n int; tiles jsonb := '[]'::jsonb; ans jsonb; dis jsonb := '[]'::jsonb; cand jsonb; guard int := 0;
begin
  s := case when d = 1 then 1 else wager_private.rnd(1, 2) end;
  a := wager_private.rnd(1, 3);
  c := wager_private.jpick('["#B6F34A","#A78BFA","#2DD4BF","#FB7185","#E2B857"]'::jsonb);
  for i in 0..4 loop tiles := tiles || jsonb_build_array(jsonb_build_object('t', 'dots', 'n', a + s * i, 'c', c)); end loop;
  n := a + s * 5;
  ans := jsonb_build_object('t', 'dots', 'n', n, 'c', c);
  while jsonb_array_length(dis) < 3 and guard < 200 loop
    guard := guard + 1;
    cand := jsonb_build_object('t', 'dots', 'n', greatest(1, least(16, n + (array[-2, -1, 1, 2, 3])[wager_private.rnd(1, 5)])), 'c', c);
    if cand <> ans and not (dis @> jsonb_build_array(cand)) then dis := dis || jsonb_build_array(cand); end if;
  end loop;
  return wager_private.pz_finish('How many dots come next?', tiles, ans, dis);
end $$;

create or replace function wager_private.gen_pattern(d int) returns jsonb
language plpgsql volatile as $$
declare kinds int[]; k int; puzzles jsonb := '[]'::jsonb;
begin
  select array_agg(x order by random()) into kinds from unnest(array[0,0,0,1,1,1,2,2,3,3]) x;
  foreach k in array kinds loop
    puzzles := puzzles || jsonb_build_array(case k
      when 0 then wager_private.pz_numeric(d)
      when 1 then wager_private.pz_shape(d)
      when 2 then wager_private.pz_rotation(d)
      else wager_private.pz_count(d) end);
  end loop;
  return jsonb_build_object('puzzles', puzzles);
end $$;

create or replace function wager_private.generate_content(p_game text, d int) returns jsonb
language plpgsql volatile as $$
begin
  return case p_game
    when 'reaction' then wager_private.gen_reaction(d)
    when 'memory'   then wager_private.gen_memory(d)
    when 'math'     then wager_private.gen_math(d)
    when 'typing'   then wager_private.gen_typing(d)
    when 'pattern'  then wager_private.gen_pattern(d)
    else null end;
end $$;

-- ---------------------------------------------------------------------
-- Per-attempt state and what a player is allowed to see
-- ---------------------------------------------------------------------

create or replace function wager_private.initial_state(p_game text) returns jsonb
language sql stable as $$
  select case p_game
    when 'math'    then jsonb_build_object('next', 0, 'score', 0, 'streak', 0, 'best_streak', 0, 'correct', 0, 'wrong', 0)
    when 'pattern' then jsonb_build_object('next', 0, 'correct', 0)
    when 'memory'  then jsonb_build_object('len', 3, 'lives', 2, 'tries', 0, 'sum', 0, 'best', 0, 'correct', 0, 'total', 0, 'shown_at', now())
    else '{}'::jsonb end;
$$;

create or replace function wager_private.math_public(c jsonb, i int) returns jsonb
language sql immutable as $$
  select case when i < jsonb_array_length(c -> 'problems') then
    jsonb_build_object('i', i, 'a', c -> 'problems' -> i -> 'a', 'op', c -> 'problems' -> i -> 'op', 'b', c -> 'problems' -> i -> 'b',
                       'len', length((c -> 'problems' -> i ->> 'ans')))
  end;
$$;

create or replace function wager_private.pattern_public(c jsonb, i int) returns jsonb
language sql immutable as $$
  select case when i < jsonb_array_length(c -> 'puzzles') then (c -> 'puzzles' -> i) - 'ans' || jsonb_build_object('i', i) end;
$$;

create or replace function wager_private.public_view(p_game text, c jsonb, st jsonb) returns jsonb
language plpgsql stable as $$
declare len int;
begin
  if p_game = 'reaction' then return c;
  elsif p_game = 'typing' then return c;
  elsif p_game = 'math' then
    return jsonb_build_object('duration_s', c -> 'duration_s', 'problem', wager_private.math_public(c, (st ->> 'next')::int),
                              'score', (st ->> 'score')::int, 'streak', (st ->> 'streak')::int, 'correct', (st ->> 'correct')::int);
  elsif p_game = 'pattern' then
    return jsonb_build_object('total', jsonb_array_length(c -> 'puzzles'), 'correct', (st ->> 'correct')::int,
                              'puzzle', wager_private.pattern_public(c, (st ->> 'next')::int));
  elsif p_game = 'memory' then
    len := (st ->> 'len')::int;
    return jsonb_build_object('pool', c -> 'pool', 'show_ms', c -> 'show_ms', 'lives', (st ->> 'lives')::int, 'len', len,
      'score', least(1000, (st ->> 'sum')::int * 14),
      'seq', case when len <= 12 and (st ->> 'lives')::int > 0 then c -> 'seqs' -> (len - 3) -> ((st ->> 'tries')::int) end);
  end if;
  return null;
end $$;

-- ---------------------------------------------------------------------
-- Step-by-step actions (server records every answer with its own clock)
-- Returns jsonb; updates st in place via the returned 'state' key.
-- ---------------------------------------------------------------------

create or replace function wager_private.step_math(c jsonb, st jsonb, started timestamptz, p jsonb) returns jsonb
language plpgsql volatile as $$
declare
  i int; v int; ans int; ok boolean; streak int; score int; prob jsonb;
begin
  if coalesce(p ->> 'i', '') !~ '^\d{1,4}$' then raise exception 'invalid_input'; end if;
  i := (p ->> 'i')::int;
  if i <> (st ->> 'next')::int then raise exception 'out_of_order'; end if;
  if now() > started + make_interval(secs => (c ->> 'duration_s')::int + 1.5) then
    return jsonb_build_object('expired', true, 'state', st);
  end if;
  if st ? 'last_at' and now() < (st ->> 'last_at')::timestamptz + interval '120 milliseconds' then raise exception 'too_fast'; end if;
  prob := c -> 'problems' -> i;
  if prob is null then return jsonb_build_object('expired', true, 'state', st); end if;
  ans := (prob ->> 'ans')::int;
  v := case when coalesce(p ->> 'v', '') ~ '^\d{1,7}$' then (p ->> 'v')::int end;
  ok := v is not null and v = ans;
  streak := (st ->> 'streak')::int; score := (st ->> 'score')::int;
  if ok then
    streak := streak + 1;
    score := score + 45 + least(streak - 1, 5) * 3;
    st := jsonb_set(st, '{correct}', to_jsonb((st ->> 'correct')::int + 1));
  else
    streak := 0; score := score - 10;
    st := jsonb_set(st, '{wrong}', to_jsonb((st ->> 'wrong')::int + 1));
  end if;
  st := st || jsonb_build_object('next', i + 1, 'streak', streak, 'score', score,
                                 'best_streak', greatest((st ->> 'best_streak')::int, streak), 'last_at', now());
  return jsonb_build_object('correct', ok, 'answer', ans, 'score', greatest(score, 0), 'streak', streak,
                            'next', wager_private.math_public(c, i + 1), 'state', st);
end $$;

create or replace function wager_private.step_pattern(c jsonb, st jsonb, started timestamptz, p jsonb) returns jsonb
language plpgsql volatile as $$
declare i int; ch int; ok boolean; pz jsonb; total int := jsonb_array_length(c -> 'puzzles');
begin
  if coalesce(p ->> 'i', '') !~ '^\d{1,2}$' or coalesce(p ->> 'choice', '') !~ '^[0-3]$' then raise exception 'invalid_input'; end if;
  i := (p ->> 'i')::int; ch := (p ->> 'choice')::int;
  if i <> (st ->> 'next')::int or i >= total then raise exception 'out_of_order'; end if;
  if now() > started + interval '240 seconds' then return jsonb_build_object('expired', true, 'state', st); end if;
  pz := c -> 'puzzles' -> i;
  ok := ch = (pz ->> 'ans')::int;
  st := st || jsonb_build_object('next', i + 1, 'correct', (st ->> 'correct')::int + case when ok then 1 else 0 end);
  return jsonb_build_object('correct', ok, 'ans', (pz ->> 'ans')::int, 'correct_count', (st ->> 'correct')::int,
                            'done', i + 1 >= total, 'next', wager_private.pattern_public(c, i + 1), 'state', st);
end $$;

create or replace function wager_private.step_memory(c jsonb, st jsonb, started timestamptz, p jsonb) returns jsonb
language plpgsql volatile as $$
declare
  resp jsonb := p -> 'response';
  len int := (st ->> 'len')::int;
  lives int := (st ->> 'lives')::int;
  tries int := (st ->> 'tries')::int;
  expected jsonb; matched int := 0; k int; is_full boolean; done boolean; min_ms numeric;
begin
  if lives <= 0 or len > 12 then raise exception 'already_done'; end if;
  if now() > started + interval '300 seconds' then return jsonb_build_object('expired', true, 'state', st); end if;
  if resp is null or jsonb_typeof(resp) <> 'array' or jsonb_array_length(resp) < 1 or jsonb_array_length(resp) > len then
    raise exception 'invalid_input';
  end if;
  expected := c -> 'seqs' -> (len - 3) -> tries;
  min_ms := len * (c ->> 'show_ms')::int * 0.8;
  if now() < (st ->> 'shown_at')::timestamptz + make_interval(secs => min_ms / 1000.0) then raise exception 'too_fast'; end if;
  for k in 0..jsonb_array_length(resp) - 1 loop
    exit when (resp -> k) is distinct from (expected -> k);
    matched := matched + 1;
  end loop;
  is_full := matched = len and jsonb_array_length(resp) = len;
  st := st || jsonb_build_object('total', (st ->> 'total')::int + jsonb_array_length(resp), 'correct', (st ->> 'correct')::int + matched);
  if is_full then
    st := st || jsonb_build_object('sum', (st ->> 'sum')::int + len, 'best', len, 'len', len + 1, 'tries', 0);
    len := len + 1; tries := 0;
  else
    lives := lives - 1; tries := least(tries + 1, 2);
    st := st || jsonb_build_object('lives', lives, 'tries', tries);
  end if;
  done := lives <= 0 or len > 12;
  st := st || jsonb_build_object('shown_at', now());
  return jsonb_build_object('correct', is_full, 'expected', expected, 'lives', lives, 'len', len,
    'score', least(1000, (st ->> 'sum')::int * 14), 'done', done,
    'next_seq', case when not done then c -> 'seqs' -> (len - 3) -> tries end, 'state', st);
end $$;

-- ---------------------------------------------------------------------
-- Final scoring. Returns { score, details } — details.stats is display-ready.
-- A rejected run scores 0 and carries details.flag.
-- ---------------------------------------------------------------------

create or replace function wager_private.score_attempt(p_game text, c jsonb, st jsonb, p jsonb, elapsed_ms numeric) returns jsonb
language plpgsql volatile as $$
declare
  score int := 0; details jsonb; flag text;
  -- reaction
  times jsonb; t jsonb; v int; total int := 0; fs int := 0; best int; valid_wait int := 0; avg int; k int;
  -- typing
  txt text; typed text; ks int; errs int; correct_chars int := 0; wrong_final int; secs numeric; wpm int; acc numeric;
  -- pattern
  correct int; bonus int;
begin
  if p_game = 'reaction' then
    times := p -> 'times';
    if times is null or jsonb_typeof(times) <> 'array' or jsonb_array_length(times) <> 5 then
      flag := 'invalid_payload';
    else
      for k in 0..4 loop
        t := times -> k;
        if jsonb_typeof(t) = 'number' then
          v := round((t #>> '{}')::numeric)::int;
          if v < 100 then flag := 'implausible_reaction'; end if;
          v := least(v, 1500);
          total := total + v;
          valid_wait := valid_wait + (c -> 'rounds' -> k ->> 'delay')::int;
          best := least(coalesce(best, v), v);
        else
          fs := fs + 1; total := total + 500;
        end if;
      end loop;
      avg := round(total / 5.0);
      -- The client cannot finish faster than the server-issued waits plus the reactions plus inter-round pauses.
      if flag is null and elapsed_ms < valid_wait + (total - fs * 500) + 4 * 1000 - 2500 then flag := 'timing_mismatch'; end if;
      if elapsed_ms > 75000 then flag := coalesce(flag, 'late'); end if;
      if flag is null then score := round(greatest(0, least(1000, (520 - avg) * 2.8))); end if;
    end if;
    details := jsonb_build_object('avg_ms', avg, 'best_ms', best, 'false_starts', fs, 'stats', jsonb_build_array(
      jsonb_build_object('label', 'Average', 'value', coalesce(avg::text || ' ms', '—')),
      jsonb_build_object('label', 'Fastest', 'value', coalesce(best::text || ' ms', '—')),
      jsonb_build_object('label', 'False starts', 'value', fs),
      jsonb_build_object('label', 'Rounds', 'value', 5)));

  elsif p_game = 'memory' then
    score := least(1000, (st ->> 'sum')::int * 14);
    details := jsonb_build_object('longest', (st ->> 'best')::int, 'stats', jsonb_build_array(
      jsonb_build_object('label', 'Longest', 'value', case when (st ->> 'best')::int > 0 then (st ->> 'best') else '—' end),
      jsonb_build_object('label', 'Accuracy', 'value', case when (st ->> 'total')::int > 0 then round(100.0 * (st ->> 'correct')::int / (st ->> 'total')::int)::text || '%' else '—' end),
      jsonb_build_object('label', 'Items recalled', 'value', (st ->> 'correct')::int),
      jsonb_build_object('label', 'Lives left', 'value', greatest(0, (st ->> 'lives')::int))));

  elsif p_game = 'math' then
    score := greatest(0, least(1000, (st ->> 'score')::int));
    details := jsonb_build_object('correct', (st ->> 'correct')::int, 'stats', jsonb_build_array(
      jsonb_build_object('label', 'Correct', 'value', (st ->> 'correct')::int),
      jsonb_build_object('label', 'Accuracy', 'value', case when (st ->> 'correct')::int + (st ->> 'wrong')::int > 0
        then round(100.0 * (st ->> 'correct')::int / ((st ->> 'correct')::int + (st ->> 'wrong')::int))::text || '%' else '—' end),
      jsonb_build_object('label', 'Answered', 'value', (st ->> 'next')::int),
      jsonb_build_object('label', 'Best streak', 'value', (st ->> 'best_streak')::int)));

  elsif p_game = 'typing' then
    txt := c ->> 'text';
    typed := left(coalesce(p ->> 'typed', ''), length(txt));
    ks := case when coalesce(p ->> 'keystrokes', '') ~ '^\d{1,6}$' then (p ->> 'keystrokes')::int else 0 end;
    errs := case when coalesce(p ->> 'errors', '') ~ '^\d{1,6}$' then (p ->> 'errors')::int else 0 end;
    for k in 1..length(typed) loop
      if substr(typed, k, 1) = substr(txt, k, 1) then correct_chars := correct_chars + 1; end if;
    end loop;
    wrong_final := length(typed) - correct_chars;
    ks := greatest(ks, length(typed));
    errs := least(greatest(errs, wrong_final), ks);
    secs := greatest(elapsed_ms / 1000.0, 1);
    wpm := round(correct_chars / 5.0 / (least(secs, 120) / 60.0));
    acc := case when ks > 0 then (ks - errs)::numeric / ks else 0 end;
    if secs > 135 then flag := 'late';
    elsif wpm > 220 then flag := 'implausible_speed';
    end if;
    if flag is null then score := round(greatest(0, least(1000, wpm * acc * acc * 9.5))); end if;
    details := jsonb_build_object('wpm', wpm, 'accuracy', round(acc * 100), 'completed', length(typed) = length(txt), 'stats', jsonb_build_array(
      jsonb_build_object('label', 'Speed', 'value', wpm || ' WPM'),
      jsonb_build_object('label', 'Accuracy', 'value', round(acc * 100) || '%'),
      jsonb_build_object('label', 'Time', 'value', round(least(secs, 120), 1) || 's'),
      jsonb_build_object('label', 'Errors', 'value', errs)));

  elsif p_game = 'pattern' then
    correct := (st ->> 'correct')::int;
    secs := elapsed_ms / 1000.0;
    bonus := round(200 * greatest(0, 1 - secs / 110) * (correct / 10.0));
    score := least(1000, correct * 80 + bonus);
    details := jsonb_build_object('solved', correct, 'stats', jsonb_build_array(
      jsonb_build_object('label', 'Solved', 'value', correct || '/10'),
      jsonb_build_object('label', 'Accuracy', 'value', (correct * 10) || '%'),
      jsonb_build_object('label', 'Time', 'value', round(least(secs, 240), 1) || 's'),
      jsonb_build_object('label', 'Time bonus', 'value', '+' || bonus)));
  end if;

  if flag is not null then details := details || jsonb_build_object('flag', flag); score := 0; end if;
  return jsonb_build_object('score', score, 'details', details);
end $$;

-- Headline shown on the result screen
create or replace function wager_private.headline(p_game text, d jsonb) returns text
language sql immutable as $$
  select case
    when d ? 'flag' then 'Run rejected by server validation (' || (d ->> 'flag') || ')'
    when p_game = 'reaction' then coalesce((d ->> 'avg_ms') || ' ms average', 'Reaction run complete')
    when p_game = 'memory'   then case when (d ->> 'longest')::int > 0 then 'Longest sequence: ' || (d ->> 'longest') else 'No sequence completed' end
    when p_game = 'math'     then (d ->> 'correct') || ' correct in 60 seconds'
    when p_game = 'typing'   then (d ->> 'wpm') || ' WPM at ' || (d ->> 'accuracy') || '% accuracy'
    when p_game = 'pattern'  then (d ->> 'solved') || '/10 puzzles solved'
    else 'Run complete' end;
$$;
