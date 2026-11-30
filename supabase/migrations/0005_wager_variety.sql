-- =====================================================================
-- WAGER — content generators with variety, anti-repetition and levels
--
-- Levels 1–5 drive every generator. A match's level comes from both
-- players' per-game rating and recent verified scores, so a competitive
-- match is pitched at the pair and BOTH players receive the identical
-- generated content (fairness). Practice difficulty picks a band of levels
-- and the player's own results move them within it.
--
-- Every generator returns { ..., keys: [...] }. Keys of items a player has
-- been shown are written to wager_private.content_seen and the generators
-- prefer items neither player has seen.
-- =====================================================================

-- Older single-difficulty generators from 0002 are replaced below.
drop function if exists wager_private.generate_content(text, int);
drop function if exists wager_private.gen_reaction(int);
drop function if exists wager_private.gen_memory(int);
drop function if exists wager_private.gen_math(int);
drop function if exists wager_private.gen_typing(int);
drop function if exists wager_private.gen_pattern(int);
drop function if exists wager_private.pz_numeric(int);

-- ---------------------------------------------------------------------
-- Small helpers
-- ---------------------------------------------------------------------

create or replace function wager_private.clamp(v int, lo int, hi int) returns int
language sql immutable as $$ select greatest(lo, least(hi, v)) $$;

create or replace function wager_private.word(p_kind text) returns text
language sql volatile as $$ select word from wager_private.word_bank where kind = p_kind order by random() limit 1 $$;

create or replace function wager_private.words(p_kind text, n int) returns text[]
language sql volatile as $$ select array(select word from wager_private.word_bank where kind = p_kind order by random() limit n) $$;

create or replace function wager_private.an(w text) returns text
language sql immutable as $$ select case when lower(left(w, 1)) in ('a','e','i','o','u') then 'an ' else 'a ' end || w $$;

create or replace function wager_private.ordinal(n int) returns text
language sql immutable as $$
  select n || case when n % 100 between 11 and 13 then 'th' when n % 10 = 1 then 'st'
                   when n % 10 = 2 then 'nd' when n % 10 = 3 then 'rd' else 'th' end $$;

create or replace function wager_private.pick(arr text[]) returns text
language sql volatile as $$ select arr[1 + floor(random() * array_length(arr, 1))::int] $$;

create or replace function wager_private.shuffled(arr text[]) returns text[]
language sql volatile as $$ select coalesce(array(select x from unnest(arr) x order by random()), '{}') $$;

create or replace function wager_private.hhmm(m int) returns text
language sql immutable as $$ select lpad((((m % 1440) + 1440) % 1440 / 60)::text, 2, '0') || ':' || lpad((((m % 1440) + 1440) % 1440 % 60)::text, 2, '0') $$;

create or replace function wager_private.caesar(w text, s int, rev boolean) returns text
language sql immutable as $$
  select string_agg(chr(65 + (((ascii(ch) - 65 + s) % 26) + 26) % 26), '' order by case when rev then -i else i end)
  from unnest(string_to_array(w, null)) with ordinality u(ch, i) $$;

-- Multiple-choice item: up to three distinct wrong answers (taken in random order), shuffled options.
create or replace function wager_private.mc(p_prompt text, p_correct text, p_wrong text[], p_extra jsonb default '{}') returns jsonb
language plpgsql volatile set search_path = wager_private, public, pg_temp as $$
declare ws text[] := '{}'; w text; opts jsonb; idx int;
begin
  foreach w in array shuffled(coalesce(p_wrong, '{}')) loop
    if w is not null and w <> p_correct and not (w = any(ws)) and coalesce(array_length(ws, 1), 0) < 3 then ws := ws || w; end if;
  end loop;
  select jsonb_agg(v order by random()) into opts from unnest(array[p_correct] || ws) v;
  select (o.ord - 1)::int into idx from jsonb_array_elements_text(opts) with ordinality o(v, ord) where o.v = p_correct limit 1;
  return coalesce(p_extra, '{}') || jsonb_build_object('prompt', p_prompt, 'opts', opts, 'ans', idx);
end $$;

-- Three plausible wrong numbers near ans (never below lo).
create or replace function wager_private.num_wrong(ans int, spread int, lo int default 0) returns text[]
language plpgsql volatile set search_path = wager_private, public, pg_temp as $$
declare res text[] := '{}'; c int; g int := 0;
begin
  while coalesce(array_length(res, 1), 0) < 3 and g < 200 loop
    g := g + 1;
    c := ans + (case when random() < 0.5 then -1 else 1 end) * rnd(1, greatest(3, spread));
    if c <> ans and c >= lo and not (c::text = any(res)) then res := res || c::text; end if;
  end loop;
  return res;
end $$;

-- ---------------------------------------------------------------------
-- Player level, content history, match creation
-- ---------------------------------------------------------------------

-- 1–5 from the per-game rating, nudged by the last few verified scores.
create or replace function wager_private.player_level(p_uid uuid, p_game text) returns int
language plpgsql stable set search_path = wager_private, public, pg_temp as $$
declare r int; avg_s numeric; n int; lvl int;
begin
  if p_uid is null then return 2; end if;
  select rating into r from public.player_stats where user_id = p_uid and game_id = p_game;
  r := coalesce(r, 1200);
  lvl := case when r < 1150 then 1 when r < 1250 then 2 when r < 1350 then 3 when r < 1500 then 4 else 5 end;
  select avg(score), count(*) into avg_s, n from (
    select a.score from public.match_attempts a join public.matches m on m.id = a.match_id
    where a.user_id = p_uid and m.game_id = p_game and a.finished_at is not null
      and a.score is not null and not coalesce(a.details ? 'flag', false)
    order by a.finished_at desc limit 6) s;
  if n >= 3 then
    if avg_s >= 760 then lvl := lvl + 1; elsif avg_s < 320 then lvl := lvl - 1; end if;
  end if;
  return clamp(lvl, 1, 5);
end $$;

-- Ranked: the pair's level. Practice/challenge: the chosen difficulty is a band (Easy 1–2, Medium 2–4, Hard 4–5).
create or replace function wager_private.match_level(p_game text, p_mode text, p_d int, p1 uuid, p2 uuid) returns int
language plpgsql stable set search_path = wager_private, public, pg_temp as $$
declare l1 int := player_level(p1, p_game); l2 int; base int;
begin
  l2 := case when p2 is null then l1 else player_level(p2, p_game) end;
  base := round((l1 + l2) / 2.0);
  if p_mode = 'ranked' then return base; end if;
  return case p_d when 1 then clamp(base, 1, 2) when 2 then clamp(base, 2, 4) else clamp(base, 4, 5) end;
end $$;

-- Most recent first, so array_position() ranks older items as better repeats when a pool runs dry.
create or replace function wager_private.seen_keys(p_players uuid[], p_game text) returns text[]
language sql stable set search_path = wager_private, public, pg_temp as $$
  select coalesce(array_agg(item_key order by last_seen desc), '{}') from (
    select item_key, max(seen_at) last_seen from wager_private.content_seen
    where user_id = any(p_players) and game_id = p_game and seen_at > now() - interval '180 days'
    group by item_key order by max(seen_at) desc limit 6000) s;
$$;

-- Sort key for bank selection: unseen items first, then the least recently seen.
create or replace function wager_private.staleness(seen text[], k text) returns int
language sql immutable as $$ select coalesce(array_position(seen, k), 1000000) $$;

create or replace function wager_private.create_match(p_game text, p_mode text, p_d int, p1 uuid, p2 uuid,
  p_start timestamptz, p_ends timestamptz, p_challenge uuid) returns uuid
language plpgsql set search_path = wager_private, public, pg_temp as $$
declare mid uuid; content jsonb; lvl int; d int := p_d; players uuid[] := array_remove(array[p1, p2], null);
begin
  lvl := match_level(p_game, p_mode, p_d, p1, p2);
  content := generate_content(p_game, lvl, seen_keys(players, p_game));
  if content is null then raise exception 'game_unavailable'; end if;
  if p_mode = 'ranked' then d := case when lvl <= 1 then 1 when lvl <= 3 then 2 else 3 end; end if;
  insert into public.matches (game_id, mode, difficulty, player1, player2, start_at, ends_at, challenge_id)
  values (p_game, p_mode, d, p1, p2, p_start, p_ends, p_challenge) returning id into mid;
  insert into wager_private.match_secrets (match_id, content) values (mid, content);
  insert into wager_private.content_seen (user_id, game_id, item_key)
  select u, p_game, k
  from unnest(players) u
  cross join (select distinct k from jsonb_array_elements_text(coalesce(content -> 'keys', '[]'::jsonb)) k) ks
  on conflict (user_id, game_id, item_key) do update set seen_at = now();
  if random() < 0.01 then delete from wager_private.content_seen where seen_at < now() - interval '180 days'; end if;
  return mid;
end $$;

-- ---------------------------------------------------------------------
-- Reaction: classic / color hunt / shape hunt, decoys scale with level
-- ---------------------------------------------------------------------

create or replace function wager_private.gen_reaction(lvl int) returns jsonb
language plpgsql volatile set search_path = wager_private, public, pg_temp as $$
declare
  mode text := pick(case when lvl = 1 then array['classic','color'] else array['classic','color','shape'] end);
  pal jsonb := '[{"n":"blue","c":"#60A5FA"},{"n":"pink","c":"#F472B6"},{"n":"orange","c":"#FB923C"},{"n":"purple","c":"#A78BFA"},{"n":"teal","c":"#2DD4BF"},{"n":"yellow","c":"#FDE047"},{"n":"green","c":"#B6F34A"}]';
  shapes text[] := array['circle','square','triangle','diamond','hexagon','star','plus','bolt'];
  base_c text := pick(array['#60A5FA','#F472B6','#FB923C','#A78BFA','#2DD4BF']);
  rounds jsonb := '[]'; r int; nd int; k int; t int; dur int; target jsonb; decoys jsonb; dc jsonb; s text;
begin
  dur := (array[720, 640, 560, 500, 440])[lvl];
  for r in 1..5 loop
    nd := case lvl when 1 then rnd(0, 1) when 2 then rnd(0, 2) when 3 then rnd(1, 2) when 4 then rnd(1, 3) else rnd(2, 3) end;
    if mode = 'classic' then
      nd := case when lvl <= 2 then 0 else rnd(0, lvl - 2) end;
      target := '{"n":"green","c":"#B6F34A"}';
    elsif mode = 'color' then
      target := pal -> rnd(0, jsonb_array_length(pal) - 1);
    else
      target := jsonb_build_object('n', pick(shapes), 'c', base_c);
      target := target || jsonb_build_object('s', target ->> 'n');
    end if;
    decoys := '[]'; t := rnd(650, 1300);
    for k in 1..nd loop
      if mode = 'classic' then dc := '{"n":"yellow","c":"#E2B857"}';
      elsif mode = 'color' then
        loop dc := pal -> rnd(0, jsonb_array_length(pal) - 1); exit when dc ->> 'n' <> target ->> 'n'; end loop;
      else
        loop s := pick(shapes); exit when s <> target ->> 's'; end loop;
        dc := jsonb_build_object('n', s, 's', s, 'c', base_c);
      end if;
      decoys := decoys || jsonb_build_array(dc || jsonb_build_object('at', t));
      t := t + dur + rnd(250, 650);
    end loop;
    rounds := rounds || jsonb_build_array(jsonb_build_object('delay',
      case when nd = 0 then rnd(1300, 3800) else least(6500, t + rnd(150, 1400)) end,
      'target', target, 'decoys', decoys, 'decoy_ms', dur));
  end loop;
  return jsonb_build_object('mode', mode, 'rounds', rounds);
end $$;

-- ---------------------------------------------------------------------
-- Memory: digits / letters / symbols / colors / spatial grids, shuffled layouts
-- ---------------------------------------------------------------------

create or replace function wager_private.gen_memory(lvl int) returns jsonb
language plpgsql volatile set search_path = wager_private, public, pg_temp as $$
declare
  mode text := pick(case lvl when 1 then array['digits','letters','colors']
                             when 2 then array['digits','symbols','colors','grid']
                             when 3 then array['symbols','letters','colors','grid']
                             when 4 then array['letters','grid','mixed','symbols']
                             else array['grid16','mixed','letters','symbols'] end);
  syms jsonb := '["circle","square","triangle","diamond","hexagon","star","plus","ring","bolt"]';
  pool jsonb; seqs jsonb := '[]'; tries jsonb; s jsonb; n int; len int; k int; i int; idx int; prev int;
begin
  pool := case mode
    when 'digits'  then jshuffle('["1","2","3","4","5","6","7","8","9"]')
    when 'letters' then (select jsonb_agg(to_jsonb(l)) from (select l from unnest(string_to_array('A,B,C,D,E,F,G,H,J,K,L,M,N,P,R,S,T,U,W,X,Y,Z', ',')) l order by random() limit 9) x)
    when 'symbols' then jshuffle(syms)
    when 'colors'  then jshuffle('["c:red","c:orange","c:yellow","c:green","c:teal","c:blue","c:purple","c:pink","c:white"]')
    when 'grid'    then (select jsonb_agg('g' || g order by g) from generate_series(0, 8) g)
    when 'grid16'  then (select jsonb_agg('g' || g order by g) from generate_series(0, 15) g)
    else jshuffle((select jsonb_agg(v) from (select v from jsonb_array_elements('["1","2","3","4","5","6","7","8","9"]') v order by random() limit 6) a)
               || (select jsonb_agg(v) from (select v from jsonb_array_elements(syms) v order by random() limit 6) b))
  end;
  n := jsonb_array_length(pool);
  for len in 3..12 loop
    tries := '[]';
    for k in 1..3 loop
      s := '[]'; prev := -1;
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
  return jsonb_build_object('mode', mode, 'pool', pool, 'cols', case when n > 9 then 4 else 3 end,
    'show_ms', (array[900, 820, 740, 670, 600])[lvl], 'seqs', seqs);
end $$;

-- ---------------------------------------------------------------------
-- Math: seven tiers of templates; difficulty ramps through the run
-- ---------------------------------------------------------------------

create or replace function wager_private.math_problem(t int) returns jsonb
language plpgsql volatile set search_path = wager_private, public, pg_temp as $$
declare k int; a int; b int; c int; d int; p int; n int; ans int; q text;
begin
  if t <= 1 then
    k := rnd(1, 3);
    if k <= 2 then a := rnd(1, 12); b := rnd(1, 12); q := a || ' + ' || b; ans := a + b;
    else a := rnd(4, 20); b := rnd(1, a - 1); q := a || ' − ' || b; ans := a - b; end if;
  elsif t = 2 then
    k := rnd(1, 4);
    if k = 1 then a := rnd(11, 50); b := rnd(5, 40); q := a || ' + ' || b; ans := a + b;
    elsif k = 2 then a := rnd(20, 60); b := rnd(5, a - 5); q := a || ' − ' || b; ans := a - b;
    else a := rnd(2, 9); b := rnd(2, 9); q := a || ' × ' || b; ans := a * b; end if;
  elsif t = 3 then
    k := rnd(1, 5);
    if k = 1 then a := rnd(25, 99); b := rnd(15, 99); q := a || ' + ' || b; ans := a + b;
    elsif k = 2 then a := rnd(50, 150); b := rnd(15, a - 10); q := a || ' − ' || b; ans := a - b;
    elsif k = 3 then a := rnd(3, 12); b := rnd(3, 12); q := a || ' × ' || b; ans := a * b;
    elsif k = 4 then b := rnd(2, 10); ans := rnd(2, 12); q := (b * ans) || ' ÷ ' || b;
    else a := rnd(6, 49) * 2; q := 'Half of ' || a; ans := a / 2; end if;
  elsif t = 4 then
    k := rnd(1, 6);
    if k = 1 then a := rnd(101, 499); b := rnd(12, 99); q := a || ' + ' || b; ans := a + b;
    elsif k = 2 then a := rnd(12, 30); b := rnd(3, 9); q := a || ' × ' || b; ans := a * b;
    elsif k = 3 then b := rnd(3, 12); ans := rnd(6, 20); q := (b * ans) || ' ÷ ' || b;
    elsif k = 4 then p := pick(array['10','20','25','50'])::int; n := (100 / gcd(p, 100)) * rnd(2, 20); q := p || '% of ' || n; ans := n * p / 100;
    elsif k = 5 then b := rnd(2, 6); n := b * rnd(3, 15); q := '1/' || b || ' of ' || n; ans := n / b;
    else a := rnd(11, 15); q := a || '²'; ans := a * a; end if;
  elsif t = 5 then
    k := rnd(1, 6);
    if k = 1 then a := rnd(3, 12); b := rnd(3, 9); c := rnd(5, 40); q := a || ' × ' || b || ' + ' || c; ans := a * b + c;
    elsif k = 2 then p := pick(array['5','15','30','40','60','75'])::int; n := (100 / gcd(p, 100)) * rnd(2, 12); q := p || '% of ' || n; ans := n * p / 100;
    elsif k = 3 then b := rnd(3, 8); loop a := rnd(2, b - 1); exit when gcd(a, b) = 1; end loop; n := b * rnd(3, 12); q := a || '/' || b || ' of ' || n; ans := n / b * a;
    elsif k = 4 then a := rnd(4, 20); q := '√' || (a * a); ans := a;
    elsif k = 5 then b := rnd(3, 12); ans := rnd(3, 12); q := '? × ' || b || ' = ' || (ans * b);
    else a := rnd(200, 999); b := rnd(100, a - 50); q := a || ' − ' || b; ans := a - b; end if;
  elsif t = 6 then
    k := rnd(1, 6);
    if k = 1 then a := rnd(11, 25); b := rnd(11, 19); q := a || ' × ' || b; ans := a * b;
    elsif k = 2 then a := rnd(5, 30); b := rnd(5, 30); c := rnd(3, 9); q := '(' || a || ' + ' || b || ') × ' || c; ans := (a + b) * c;
    elsif k = 3 then a := rnd(6, 15); b := rnd(6, 12); c := rnd(5, a * b - 1); q := a || ' × ' || b || ' − ' || c; ans := a * b - c;
    elsif k = 4 then a := rnd(2, 9); q := a || '³'; ans := a * a * a;
    elsif k = 5 then b := rnd(3, 9); ans := rnd(25, 111); q := (b * ans) || ' ÷ ' || b;
    else p := pick(array['10','20','30','40','60','70','80','90'])::int; n := 10 * rnd(11, 99); q := p || '% of ' || n; ans := n * p / 100; end if;
  else
    k := rnd(1, 6);
    if k = 1 then a := rnd(21, 49); b := rnd(12, 29); q := a || ' × ' || b; ans := a * b;
    elsif k = 2 then a := rnd(16, 30); q := a || '²'; ans := a * a;
    elsif k = 3 then a := rnd(4, 12); b := rnd(4, 12); c := rnd(4, 12); d := rnd(4, 12); q := a || ' × ' || b || ' + ' || c || ' × ' || d; ans := a * b + c * d;
    elsif k = 4 then p := pick(array['15','35','45','55','65','85'])::int; n := 20 * rnd(5, 40); q := p || '% of ' || n; ans := n * p / 100;
    elsif k = 5 then c := rnd(200, 900); b := rnd(50, c - 50); q := '? + ' || b || ' = ' || c; ans := c - b;
    else a := rnd(11, 31); q := '√' || (a * a); ans := a; end if;
  end if;
  return jsonb_build_object('q', q, 'ans', ans, 't', t);
end $$;

create or replace function wager_private.gen_math(lvl int, seen text[]) returns jsonb
language plpgsql volatile set search_path = wager_private, public, pg_temp as $$
declare probs jsonb := '[]'; used text[] := '{}'; keys text[] := '{}'; i int; t int; p jsonb; g int;
begin
  for i in 0..119 loop
    t := clamp(lvl + i / 10 - case when i < 4 then 1 else 0 end, 1, 7);
    g := 0;
    loop
      p := math_problem(t); g := g + 1;
      exit when g >= 12 or not ((p ->> 'q') = any(used) or (i < 40 and ('m:' || (p ->> 'q')) = any(seen)));
    end loop;
    used := used || (p ->> 'q');
    if i < 40 then keys := keys || ('m:' || (p ->> 'q')); end if;
    probs := probs || jsonb_build_array(p);
  end loop;
  return jsonb_build_object('problems', probs, 'duration_s', 60, 'keys', to_jsonb(keys));
end $$;

-- ---------------------------------------------------------------------
-- Typing: bank sentences, passages, generated sentences, word drills
-- ---------------------------------------------------------------------

create or replace function wager_private.typing_sentence(k int) returns text
language plpgsql volatile set search_path = wager_private, public, pg_temp as $$
begin
  return case k
    when 1 then 'The ' || word('adj') || ' ' || word('agent') || ' ' || word('verb') || ' the ' || word('adj') || ' ' || word('thing') || '.'
    when 2 then word('time') || ', the ' || word('adj') || ' ' || word('agent') || ' ' || word('verb') || ' the ' || word('thing') || ' ' || word('place') || '.'
    when 3 then word('name') || ' ' || word('verb') || ' the ' || word('adj') || ' ' || word('thing') || ' and ' || word('verb') || ' it ' || word('adv') || '.'
    when 4 then 'Without warning, the ' || word('agent') || ' ' || word('verb') || ' the ' || word('adj') || ' ' || word('thing') || ' ' || word('place') || '.'
    when 5 then 'The ' || word('agent') || ' ' || word('adv') || ' ' || word('verb') || ' the ' || word('thing') || ', then ' || word('verb') || ' the ' || word('adj') || ' ' || word('thing') || '.'
    else word('name') || ' and the ' || word('adj') || ' ' || word('agent') || ' ' || word('verb') || ' the ' || word('thing') || ' ' || word('place') || '.'
  end;
end $$;

create or replace function wager_private.gen_typing(lvl int, seen text[]) returns jsonb
language plpgsql volatile set search_path = wager_private, public, pg_temp as $$
declare
  target int := (array[130, 170, 215, 255, 295])[lvl];
  mode text := pick(case lvl when 1 then array['sentences','words']
                             when 2 then array['sentences','generated','words']
                             when 3 then array['sentences','generated','passage']
                             when 4 then array['sentences','passage','generated','wordmix']
                             else array['sentences','passage','wordmix'] end);
  txt text := ''; keys text[] := '{}'; rid int; rbody text; lo int; hi int; w text; n int := 0; g int := 0; tk int := rnd(1, 6);
begin
  if mode = 'passage' then
    select id, body into rid, rbody from typing_passages where difficulty = case when lvl >= 5 then 3 else 2 end
     order by staleness(seen, 'tp:' || id) desc, random() limit 1;
    if found then txt := rbody; keys := array['tp:' || rid]; else mode := 'generated'; end if;
  end if;
  if mode = 'sentences' then
    lo := (array[1, 1, 2, 2, 3])[lvl]; hi := (array[1, 2, 2, 3, 3])[lvl];
    while length(txt) < target - 25 and g < 12 loop
      g := g + 1;
      select id, body into rid, rbody from typing_sentences
       where tier between lo and hi and not (('ts:' || id) = any(keys)) and length(txt) + length(body) <= target + 70
       order by staleness(seen, 'ts:' || id) desc, random() limit 1;
      exit when not found;
      txt := ltrim(txt || ' ' || rbody); keys := keys || ('ts:' || rid);
    end loop;
    if length(txt) < 40 then mode := 'generated'; txt := ''; end if;
  end if;
  if mode = 'generated' then
    while length(txt) < target - 20 and g < 30 loop
      g := g + 1; tk := (tk + rnd(0, 4)) % 6 + 1;                     -- never the same template twice in a row
      txt := ltrim(txt || ' ' || typing_sentence(tk));
    end loop;
  elsif mode = 'words' then
    while length(txt) < target and g < 120 loop
      g := g + 1; w := word('common');
      if position(' ' || w || ' ' in ' ' || txt || ' ') = 0 then txt := ltrim(txt || ' ' || w); end if;
    end loop;
  elsif mode = 'wordmix' then
    while length(txt) < target and g < 120 loop
      g := g + 1;
      w := case when (n + 1) % 6 = 0 then rnd(10, 9999)::text else word('long') end;
      continue when position(' ' || w || ' ' in ' ' || lower(translate(txt, ',.', '  ')) || ' ') > 0;
      n := n + 1;
      if n % 6 <> 0 and random() < 0.3 then w := initcap(w); end if;
      if random() < 0.15 then w := w || ','; end if;
      txt := ltrim(txt || ' ' || w);
    end loop;
    txt := rtrim(txt, ',') || '.';
  end if;
  return jsonb_build_object('text', txt, 'mode', mode, 'limit_s', 120, 'keys', to_jsonb(keys));
end $$;

-- ---------------------------------------------------------------------
-- Pattern recognition: twelve puzzle families, tiered 1–6
-- ---------------------------------------------------------------------

create or replace function wager_private.pz_numeric(t int) returns jsonb
language plpgsql volatile set search_path = wager_private, public, pg_temp as $$
declare
  kind text; seq int[] := '{}'; a int; s int; r int; x int; y int; i int; ans int; spread int; tiles jsonb := '[]';
  primes int[] := array[2,3,5,7,11,13,17,19,23,29,31,37,41,43,47,53,59,61,67,71,73,79];
begin
  kind := pick(case t when 1 then array['arith']
                      when 2 then array['arith','geo']
                      when 3 then array['arith','geo','alt','growing']
                      when 4 then array['geo','alt','growing','squares','primes','fib']
                      when 5 then array['alt','growing','cubes','fib','interleave','multadd','primes']
                      else array['fib','interleave','multadd','cubes','triangular','alt2'] end);
  if kind = 'arith' then
    a := rnd(1, 20); s := rnd(2, case when t = 1 then 5 else 12 end);
    if t >= 3 and random() < 0.35 then s := -s; a := a + 70; end if;
    for i in 0..5 loop seq := seq || (a + s * i); end loop;
  elsif kind = 'geo' then
    if t >= 3 and random() < 0.3 then a := rnd(1, 3) * 64; for i in 0..5 loop seq := seq || (a / power(2, i))::int; end loop;
    else a := rnd(1, 4); r := case when random() < 0.5 then 2 else 3 end; for i in 0..5 loop seq := seq || (a * power(r, i))::int; end loop; end if;
  elsif kind = 'alt' then
    a := rnd(2, 15); x := rnd(2, 9); y := rnd(1, 6) * case when random() < 0.5 then -1 else 1 end;
    seq := array[a];
    for i in 1..5 loop seq := seq || (seq[i] + case when i % 2 = 1 then x else y end); end loop;
  elsif kind = 'growing' then
    a := rnd(1, 10); s := rnd(1, 3); r := rnd(1, 2); seq := array[a];
    for i in 1..5 loop seq := seq || (seq[i] + s + r * (i - 1)); end loop;
  elsif kind = 'squares' then
    a := rnd(1, 5); for i in 0..5 loop seq := seq || ((i + a) * (i + a)); end loop;
  elsif kind = 'cubes' then
    a := rnd(1, 3); for i in 0..5 loop seq := seq || ((i + a) * (i + a) * (i + a)); end loop;
  elsif kind = 'triangular' then
    a := rnd(1, 6); for i in 0..5 loop seq := seq || ((i + a) * (i + a + 1) / 2); end loop;
  elsif kind = 'primes' then
    a := rnd(1, 16); seq := primes[a:a + 5];
  elsif kind = 'fib' then
    a := rnd(1, 4); x := rnd(a, a + 4); seq := array[a, x];
    for i in 3..6 loop seq := seq || (seq[i - 1] + seq[i - 2]); end loop;
  elsif kind = 'interleave' then
    a := rnd(1, 9); s := rnd(2, 6); x := rnd(20, 40); y := rnd(2, 5) * case when random() < 0.5 then -1 else 1 end;
    seq := array[a, x, a + s, x + y, a + 2 * s, x + 2 * y];
  elsif kind = 'multadd' then
    if random() < 0.5 then a := rnd(1, 5); s := 2; r := pick(array['1','-1','3'])::int;
    else a := rnd(1, 3); s := 3; r := pick(array['-1','1'])::int; end if;
    seq := array[a];
    for i in 1..5 loop seq := seq || (seq[i] * s + r); end loop;
  else -- alt2: ×2 then +k
    a := rnd(1, 6); x := rnd(1, 5); seq := array[a];
    for i in 1..5 loop seq := seq || case when i % 2 = 1 then seq[i] * 2 else seq[i] + x end; end loop;
  end if;
  ans := seq[6];
  spread := greatest(3, round(abs(ans) * 0.2)::int);
  for i in 1..5 loop tiles := tiles || jsonb_build_array(jsonb_build_object('t', 'num', 'v', seq[i])); end loop;
  return pz_finish('Which number comes next?', tiles, jsonb_build_object('t', 'num', 'v', ans),
    (select jsonb_agg(jsonb_build_object('t', 'num', 'v', w::int)) from unnest(num_wrong(ans, spread, least(0, ans - spread))) w))
    || jsonb_build_object('fam', 'num:' || kind);
end $$;

create or replace function wager_private.pz_letters(t int) returns jsonb
language plpgsql volatile set search_path = wager_private, public, pg_temp as $$
declare s int; a int; i int; idx int[] := '{}'; ans int; tiles jsonb := '[]'; dis jsonb := '[]'; c int; g int := 0; growing boolean := false;
begin
  if t <= 2 then s := rnd(1, 2);
  elsif t = 3 then s := rnd(2, 3);
  elsif t = 4 then s := pick(array['-2','-3','4'])::int;
  else growing := true; s := 1; end if;
  if growing then
    a := rnd(0, 8); idx := array[a];
    for i in 1..5 loop idx := idx || (idx[i] + i); end loop;           -- +1, +2, +3, +4, +5
  else
    a := case when s > 0 then rnd(0, 25 - 5 * s) else rnd(-5 * s, 25) end;
    for i in 0..5 loop idx := idx || (a + s * i); end loop;
  end if;
  ans := idx[6];
  for i in 1..5 loop tiles := tiles || jsonb_build_array(jsonb_build_object('t', 'txt', 'v', chr(65 + idx[i]))); end loop;
  while jsonb_array_length(dis) < 3 and g < 100 loop
    g := g + 1;
    c := ans + (case when random() < 0.5 then -1 else 1 end) * rnd(1, 3);
    if c between 0 and 25 and c <> ans and not (dis @> jsonb_build_array(jsonb_build_object('t', 'txt', 'v', chr(65 + c)))) then
      dis := dis || jsonb_build_array(jsonb_build_object('t', 'txt', 'v', chr(65 + c)));
    end if;
  end loop;
  return pz_finish('Which letter comes next?', tiles, jsonb_build_object('t', 'txt', 'v', chr(65 + ans)), dis) || '{"fam":"letters"}';
end $$;

create or replace function wager_private.pz_shape_t(t int) returns jsonb
language plpgsql volatile set search_path = wager_private, public, pg_temp as $$
begin
  return pz_shape(case when t <= 1 then 1 when t <= 3 then 2 else 3 end) || '{"fam":"shape"}';
end $$;

create or replace function wager_private.pz_rotation_t(t int) returns jsonb
language plpgsql volatile set search_path = wager_private, public, pg_temp as $$
declare step int; base int; c1 text; c2 text; i int; tiles jsonb := '[]'; ans jsonb; dis jsonb := '[]'; cand jsonb; g int := 0; two boolean := t >= 5;
begin
  step := case when t <= 1 then 90 when t = 2 then pick(array['45','90'])::int else pick(array['45','90','135'])::int end;
  if t >= 4 and random() < 0.5 then step := 360 - step; end if;      -- counter-clockwise
  base := pick(array['0','45','90','180'])::int;
  c1 := pick(array['#B6F34A','#A78BFA','#2DD4BF','#FB7185','#E2B857']);
  loop c2 := pick(array['#B6F34A','#A78BFA','#2DD4BF','#FB7185','#E2B857']); exit when c2 <> c1; end loop;
  for i in 0..4 loop
    tiles := tiles || jsonb_build_array(jsonb_build_object('t', 'arrow', 'r', (base + step * i) % 360, 'c', case when two and i % 2 = 1 then c2 else c1 end));
  end loop;
  ans := jsonb_build_object('t', 'arrow', 'r', (base + step * 5) % 360, 'c', case when two then c2 else c1 end);
  while jsonb_array_length(dis) < 3 and g < 200 loop
    g := g + 1;
    cand := jsonb_build_object('t', 'arrow', 'r', 45 * rnd(0, 7), 'c', case when two and random() < 0.5 then c1 else ans ->> 'c' end);
    if cand <> ans and not (dis @> jsonb_build_array(cand)) then dis := dis || jsonb_build_array(cand); end if;
  end loop;
  return pz_finish(case when two then 'Which arrow comes next? Watch the color too.' else 'How will the arrow be rotated next?' end, tiles, ans, dis) || '{"fam":"rotation"}';
end $$;

create or replace function wager_private.pz_count_t(t int) returns jsonb
language plpgsql volatile set search_path = wager_private, public, pg_temp as $$
declare s int; a int; c text; i int; n int; tiles jsonb := '[]'; ans jsonb; dis jsonb := '[]'; cand jsonb; g int := 0;
begin
  c := pick(array['#B6F34A','#A78BFA','#2DD4BF','#FB7185','#E2B857']);
  if t <= 2 then s := case when t = 1 then 1 else rnd(1, 2) end; a := rnd(1, 3);
  else s := -rnd(2, 3); a := 16 - rnd(0, 1); end if;                -- counting down from ~16
  for i in 0..4 loop tiles := tiles || jsonb_build_array(jsonb_build_object('t', 'dots', 'n', a + s * i, 'c', c)); end loop;
  n := a + s * 5;
  ans := jsonb_build_object('t', 'dots', 'n', n, 'c', c);
  while jsonb_array_length(dis) < 3 and g < 200 loop
    g := g + 1;
    cand := jsonb_build_object('t', 'dots', 'n', clamp(n + (array[-2, -1, 1, 2, 3])[rnd(1, 5)], 1, 16), 'c', c);
    if cand <> ans and not (dis @> jsonb_build_array(cand)) then dis := dis || jsonb_build_array(cand); end if;
  end loop;
  return pz_finish('How many dots come next?', tiles, ans, dis) || '{"fam":"count"}';
end $$;

-- Sizes cycle small → medium → large; from tier 4 the shape cycles too.
create or replace function wager_private.pz_size(t int) returns jsonb
language plpgsql volatile set search_path = wager_private, public, pg_temp as $$
declare
  zs numeric[] := array[0.45, 0.7, 1.0]; shapes text[] := shuffled(array['circle','square','triangle','diamond','hexagon','star']);
  c text := pick(array['#B6F34A','#A78BFA','#2DD4BF','#FB7185','#E2B857']);
  off int := rnd(0, 2); i int; tiles jsonb := '[]'; ans jsonb; dis jsonb := '[]'; cand jsonb; g int := 0; two boolean := t >= 4;
  rev boolean := random() < 0.5;
begin
  if rev then zs := array[1.0, 0.7, 0.45]; end if;
  for i in 0..4 loop
    tiles := tiles || jsonb_build_array(jsonb_build_object('t', 'shape', 's', case when two then shapes[1 + i % 2] else shapes[1] end, 'c', c, 'z', zs[1 + (i + off) % 3]));
  end loop;
  ans := jsonb_build_object('t', 'shape', 's', case when two then shapes[2] else shapes[1] end, 'c', c, 'z', zs[1 + (5 + off) % 3]);
  while jsonb_array_length(dis) < 3 and g < 200 loop
    g := g + 1;
    cand := jsonb_build_object('t', 'shape', 's', case when random() < 0.6 then ans ->> 's' else shapes[rnd(1, 3)] end, 'c', c, 'z', zs[rnd(1, 3)]);
    if cand <> ans and not (dis @> jsonb_build_array(cand)) then dis := dis || jsonb_build_array(cand); end if;
  end loop;
  return pz_finish('Which tile continues the pattern?', tiles, ans, dis) || '{"fam":"size"}';
end $$;

-- Odd one out: no sequence, four options, one breaks the rule.
create or replace function wager_private.pz_odd(t int) returns jsonb
language plpgsql volatile set search_path = wager_private, public, pg_temp as $$
declare
  kind text; same jsonb := '[]'; odd jsonb; s text; s2 text; c text; c2 text; k int; v int; i int; g int := 0;
  cols text[] := array['#B6F34A','#A78BFA','#2DD4BF','#FB7185','#E2B857','#60A5FA'];
  shp text[] := array['circle','square','triangle','diamond','hexagon','star'];
  primes int[] := array[11,13,17,19,23,29,31,37,41,43,47,53,59,61,67,71,73,79,83,89,97];
  comp int[] := array[21,27,33,39,49,51,57,63,69,77,81,87,91,93];
begin
  kind := pick(case t when 1 then array['color','shape']
                      when 2 then array['color','shape','parity']
                      when 3 then array['parity','multiple','vowel']
                      when 4 then array['multiple','square','vowel']
                      else array['prime','digitsum','multiple','square'] end);
  if kind = 'color' then            -- same color, different shapes; the odd one has another color
    shp := shuffled(shp); c := pick(cols); loop c2 := pick(cols); exit when c2 <> c; end loop;
    for i in 1..3 loop same := same || jsonb_build_array(jsonb_build_object('t', 'shape', 's', shp[i], 'c', c)); end loop;
    odd := jsonb_build_object('t', 'shape', 's', shp[4], 'c', c2);
  elsif kind = 'shape' then         -- same shape, different colors; the odd one has another shape
    cols := shuffled(cols); s := pick(shp); loop s2 := pick(shp); exit when s2 <> s; end loop;
    for i in 1..3 loop same := same || jsonb_build_array(jsonb_build_object('t', 'shape', 's', s, 'c', cols[i])); end loop;
    odd := jsonb_build_object('t', 'shape', 's', s2, 'c', cols[4]);
  elsif kind = 'parity' then
    k := rnd(0, 1);
    while jsonb_array_length(same) < 3 and g < 100 loop
      g := g + 1; v := rnd(5, 49) * 2 + k;
      if not (same @> jsonb_build_array(jsonb_build_object('t', 'num', 'v', v))) then same := same || jsonb_build_array(jsonb_build_object('t', 'num', 'v', v)); end if;
    end loop;
    odd := jsonb_build_object('t', 'num', 'v', rnd(5, 49) * 2 + 1 - k);
  elsif kind = 'multiple' then
    k := rnd(3, 9);
    while jsonb_array_length(same) < 3 and g < 100 loop
      g := g + 1; v := k * rnd(2, 99 / k);
      if v >= 10 and not (same @> jsonb_build_array(jsonb_build_object('t', 'num', 'v', v))) then same := same || jsonb_build_array(jsonb_build_object('t', 'num', 'v', v)); end if;
    end loop;
    loop v := rnd(11, 98); exit when v % k <> 0 and v % 2 = (same -> 0 ->> 'v')::int % 2; end loop;   -- same parity as a member, so parity is no clue
    odd := jsonb_build_object('t', 'num', 'v', v);
  elsif kind = 'square' then
    for v in select x * x from generate_series(4, 9) x order by random() limit 3 loop
      same := same || jsonb_build_array(jsonb_build_object('t', 'num', 'v', v));
    end loop;
    loop v := rnd(17, 80); exit when sqrt(v) <> floor(sqrt(v)); end loop;
    odd := jsonb_build_object('t', 'num', 'v', v);
  elsif kind = 'prime' then
    for v in select p from unnest(primes) p order by random() limit 3 loop same := same || jsonb_build_array(jsonb_build_object('t', 'num', 'v', v)); end loop;
    odd := jsonb_build_object('t', 'num', 'v', comp[rnd(1, array_length(comp, 1))]);
  elsif kind = 'digitsum' then
    k := rnd(8, 14);
    while jsonb_array_length(same) < 3 and g < 200 loop
      g := g + 1; v := rnd(19, 98);
      if v / 10 + v % 10 = k and not (same @> jsonb_build_array(jsonb_build_object('t', 'num', 'v', v))) then same := same || jsonb_build_array(jsonb_build_object('t', 'num', 'v', v)); end if;
    end loop;
    loop v := rnd(19, 98); exit when v / 10 + v % 10 in (k - 1, k + 1); end loop;
    odd := jsonb_build_object('t', 'num', 'v', v);
  else -- vowel
    k := rnd(0, 1);
    for s in select l from unnest(case when k = 0 then array['A','E','I','O','U'] else array['B','C','D','F','G','K','M','P','R','T'] end) l order by random() limit 3 loop
      same := same || jsonb_build_array(jsonb_build_object('t', 'txt', 'v', s));
    end loop;
    odd := jsonb_build_object('t', 'txt', 'v', pick(case when k = 0 then array['B','C','D','F','G','K','M','P','R','T'] else array['A','E','I','O','U'] end));
  end if;
  return pz_finish('Which one does not belong?', '[]'::jsonb, odd, same) || jsonb_build_object('fam', 'odd:' || kind);
end $$;

create or replace function wager_private.gen_pattern(lvl int, seen text[]) returns jsonb
language plpgsql volatile set search_path = wager_private, public, pg_temp as $$
declare
  offs int[] := array[-1, -1, 0, 0, 0, 0, 1, 1, 1, 2];
  puzzles jsonb := '[]'; keys text[] := '{}'; i int; t int; fams text[]; fam text; prev text := ''; pz jsonb; key text; g int;
begin
  for i in 1..10 loop
    t := clamp(lvl + offs[i], 1, 6);
    fams := case t when 1 then array['num','num','shape','rotation','count','odd']
                   when 2 then array['num','num','letters','shape','rotation','count','size','odd']
                   when 3 then array['num','num','letters','shape','rotation','count','size','odd']
                   when 4 then array['num','num','letters','shape','rotation','size','odd']
                   when 5 then array['num','num','letters','rotation','size','odd']
                   else array['num','num','letters','odd'] end;
    loop fam := pick(fams); exit when fam <> prev or random() < 0.15; end loop;
    g := 0;
    loop
      pz := case fam when 'num' then pz_numeric(t) when 'letters' then pz_letters(t) when 'shape' then pz_shape_t(t)
                     when 'rotation' then pz_rotation_t(t) when 'count' then pz_count_t(t) when 'size' then pz_size(t)
                     else pz_odd(t) end;
      key := 'p:' || md5((pz -> 'tiles')::text || (pz -> 'opts' -> (pz ->> 'ans')::int)::text);
      g := g + 1;
      exit when g >= 8 or not (key = any(seen) or key = any(keys));
    end loop;
    prev := fam; keys := keys || key;
    puzzles := puzzles || jsonb_build_array(pz || jsonb_build_object('tier', t));
  end loop;
  return jsonb_build_object('puzzles', puzzles, 'keys', to_jsonb(keys));
end $$;

-- ---------------------------------------------------------------------
-- Logic puzzles: eleven procedural families
-- ---------------------------------------------------------------------

create or replace function wager_private.lg_order(t int) returns jsonb
language plpgsql volatile set search_path = wager_private, public, pg_temp as $$
declare
  n int := case when t <= 2 then 3 when t <= 4 then 4 else 5 end;
  k int := rnd(1, 4); more text; less text; top_w text; bottom_w text;
  names text[] := words('name', n); stm text[] := '{}'; i int; v int; q text; ans text;
begin
  more := (array['taller','older','faster','heavier'])[k]; less := (array['shorter','younger','slower','lighter'])[k];
  top_w := (array['tallest','oldest','fastest','heaviest'])[k]; bottom_w := (array['shortest','youngest','slowest','lightest'])[k];
  for i in 1..n - 1 loop
    if random() < 0.5 then stm := stm || (names[i] || ' is ' || more || ' than ' || names[i + 1] || '.');
    else stm := stm || (names[i + 1] || ' is ' || less || ' than ' || names[i] || '.'); end if;
  end loop;
  stm := shuffled(stm);
  v := rnd(1, case when t >= 4 then 4 else 2 end);
  if v = 1 then q := 'Who is the ' || top_w || '?'; ans := names[1];
  elsif v = 2 then q := 'Who is the ' || bottom_w || '?'; ans := names[n];
  elsif v = 3 then q := 'Who is the second ' || top_w || '?'; ans := names[2];
  else q := 'Who is the second ' || bottom_w || '?'; ans := names[n - 1]; end if;
  return mc(array_to_string(stm, ' ') || ' ' || q, ans, array_remove(names, ans));
end $$;

create or replace function wager_private.lg_days(t int) returns jsonb
language plpgsql volatile set search_path = wager_private, public, pg_temp as $$
declare days text[] := array['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']; s int := rnd(0, 6); v int; n int; a int; q text;
begin
  v := case when t <= 1 then 1 when t <= 3 then rnd(1, 2) else rnd(1, 3) end;
  n := case when t <= 1 then rnd(2, 6) when t <= 3 then rnd(8, 25) else rnd(20, 100) end;
  if v = 1 then q := 'If today is ' || days[s + 1] || ', what day will it be in ' || n || ' days?'; a := (s + n) % 7;
  elsif v = 2 then q := 'If today is ' || days[s + 1] || ', what day was it ' || n || ' days ago?'; a := ((s - n) % 7 + 7) % 7;
  else q := 'If the day before yesterday was ' || days[s + 1] || ', what day will it be tomorrow?'; a := (s + 3) % 7; end if;
  return mc(q, days[a + 1], array[days[(a + 1) % 7 + 1], days[(a + 6) % 7 + 1], days[(a + 2) % 7 + 1], days[(a + 5) % 7 + 1]]);
end $$;

create or replace function wager_private.lg_dir(t int) returns jsonb
language plpgsql volatile set search_path = wager_private, public, pg_temp as $$
declare dirs text[] := array['North','East','South','West']; s int := rnd(0, 3); cur int; n int := least(6, t + 1); i int; k int; parts text[] := '{}';
begin
  cur := s;
  for i in 1..n loop
    k := rnd(1, case when t >= 3 then 3 else 2 end);
    if k = 1 then cur := cur + 1; parts := parts || 'turn right'::text;
    elsif k = 2 then cur := cur - 1; parts := parts || 'turn left'::text;
    else cur := cur + 2; parts := parts || 'turn around'::text; end if;
  end loop;
  return mc('You are facing ' || dirs[s + 1] || '. You ' || array_to_string(parts, ', then ') || '. Which way are you facing now?',
            dirs[((cur % 4) + 4) % 4 + 1], dirs);
end $$;

create or replace function wager_private.lg_syl(t int) returns jsonb
language plpgsql volatile set search_path = wager_private, public, pg_temp as $$
declare w text[] := words('nonsense', 3); a text; b text; c text; x text := word('name'); k int; q text; ans int;
begin
  a := w[1]; b := w[2]; c := w[3];
  k := rnd(1, case when t <= 2 then 3 when t = 3 then 6 else 9 end);
  case k
    when 1 then q := 'All ' || a || 's are ' || b || 's. All ' || b || 's are ' || c || 's. Are all ' || a || 's ' || c || 's?'; ans := 0;
    when 2 then q := 'All ' || a || 's are ' || b || 's. ' || x || ' is ' || an(a) || '. Is ' || x || ' ' || an(b) || '?'; ans := 0;
    when 3 then q := 'No ' || a || 's are ' || b || 's. ' || x || ' is ' || an(b) || '. Is ' || x || ' ' || an(a) || '?'; ans := 1;
    when 4 then q := 'All ' || a || 's are ' || b || 's. ' || x || ' is ' || an(b) || '. Must ' || x || ' be ' || an(a) || '?'; ans := 2;
    when 5 then q := 'No ' || a || 's are ' || b || 's. All ' || c || 's are ' || a || 's. Can any ' || c || ' be ' || an(b) || '?'; ans := 1;
    when 6 then q := 'All ' || a || 's are ' || b || 's. No ' || b || 's are ' || c || 's. Can any ' || a || ' be ' || an(c) || '?'; ans := 1;
    when 7 then q := 'Some ' || a || 's are ' || b || 's. All ' || b || 's are ' || c || 's. Must some ' || a || 's be ' || c || 's?'; ans := 0;
    when 8 then q := 'All ' || a || 's are ' || b || 's. Some ' || b || 's are ' || c || 's. Must some ' || a || 's be ' || c || 's?'; ans := 2;
    else        q := 'Some ' || a || 's are ' || b || 's. Some ' || b || 's are ' || c || 's. Must some ' || a || 's be ' || c || 's?'; ans := 2;
  end case;
  return jsonb_build_object('prompt', q, 'opts', '["Yes","No","Cannot be determined"]'::jsonb, 'ans', ans);
end $$;

create or replace function wager_private.lg_position(t int) returns jsonb
language plpgsql volatile set search_path = wager_private, public, pg_temp as $$
declare n int := rnd(6 + t * 2, 10 + t * 5); x text; y text; nm text[] := words('name', 2); p int; m int; ans int; g int := 0;
begin
  x := nm[1]; y := nm[2];
  if t <= 2 or random() < 0.5 then
    p := rnd(2, n - 1); ans := n - p + 1;
    return mc('In a line of ' || n || ' people, ' || x || ' is ' || ordinal(p) || ' from the front. What is ' || x || '''s position counting from the back?',
              ans::text, num_wrong(ans, 2, 1));
  end if;
  loop
    g := g + 1; p := rnd(1, n); m := rnd(1, n);
    exit when abs(p - (n - m + 1)) >= 2 or g > 50;
  end loop;
  ans := abs(p - (n - m + 1)) - 1;
  return mc('In a line of ' || n || ' people, ' || x || ' is ' || ordinal(p) || ' from the front and ' || y || ' is ' || ordinal(m) || ' from the back. How many people stand between them?',
            ans::text, num_wrong(ans, 2, 0));
end $$;

create or replace function wager_private.lg_clock(t int) returns jsonb
language plpgsql volatile set search_path = wager_private, public, pg_temp as $$
declare st int := rnd(0, 23) * 60 + 5 * rnd(0, 11); dh int; dm int; back boolean := t >= 4 and random() < 0.5; d int; ans int; dur text; wr text[] := '{}'; x int;
begin
  if t <= 1 then dh := 0; dm := pick(array['15','30','45'])::int;
  elsif t = 2 then dh := rnd(1, 3); dm := pick(array['0','30'])::int;
  elsif t = 3 then dh := rnd(1, 5); dm := 5 * rnd(1, 11);
  else dh := rnd(2, 9); dm := 5 * rnd(1, 11); end if;
  d := dh * 60 + dm; ans := st + case when back then -d else d end;
  dur := trim(case when dh > 0 then dh || ' hour' || case when dh > 1 then 's' else '' end else '' end ||
              case when dm > 0 then ' ' || dm || ' minutes' else '' end);
  foreach x in array (select array_agg(v order by random()) from unnest(array[-60, 60, -15, 15, -10, 10, -30, 30, -120, 120]) v) loop
    wr := wr || hhmm(ans + x);
  end loop;
  return mc('It is ' || hhmm(st) || ' (24-hour clock). What time ' || case when back then 'was it ' || dur || ' earlier?' else 'will it be ' || dur || ' later?' end,
            hhmm(ans), wr);
end $$;

create or replace function wager_private.lg_cipher(t int) returns jsonb
language plpgsql volatile set search_path = wager_private, public, pg_temp as $$
declare w text[] := words('code', 2); s int; rev boolean := false;
begin
  s := case when t <= 2 then 1 when t = 3 then pick(array['1','2','-1'])::int else pick(array['-3','-2','-1','1','2','3'])::int end;
  if t >= 5 and random() < 0.4 then rev := true; end if;
  return mc('In a secret code, ' || w[1] || ' is written as ' || caesar(w[1], s, rev) || '. How is ' || w[2] || ' written in the same code?',
            caesar(w[2], s, rev), array[caesar(w[2], s + 1, rev), caesar(w[2], s - 1, rev), caesar(w[2], s, not rev), caesar(w[2], -s, rev), caesar(w[2], s + 2, rev)]);
end $$;

create or replace function wager_private.lg_weights(t int) returns jsonb
language plpgsql volatile set search_path = wager_private, public, pg_temp as $$
declare o text[] := words('object', 3); m int := rnd(2, 3 + t); n int := rnd(2, 2 + t); k int := 1; ans int; q text;
begin
  if t >= 4 then k := rnd(2, 4); end if;
  ans := k * m * n;
  q := 'One ' || o[1] || ' weighs the same as ' || m || ' ' || o[2] || 's. One ' || o[2] || ' weighs the same as ' || n || ' ' || o[3] || 's. '
       || 'How many ' || o[3] || 's weigh the same as ' || case when k = 1 then 'one ' || o[1] else k || ' ' || o[1] || 's' end || '?';
  return mc(q, ans::text, array[(k * (m + n))::text, (ans + n)::text, (ans - m)::text] || num_wrong(ans, greatest(3, ans / 4), 1));
end $$;

create or replace function wager_private.lg_oddword(t int) returns jsonb
language plpgsql volatile set search_path = wager_private, public, pg_temp as $$
declare g1 text; f1 text; g2 text; same text[]; odd text;
begin
  select grp, fam into g1, f1 from wager_private.word_bank where kind = 'group' group by grp, fam order by random() limit 1;
  select grp into g2 from wager_private.word_bank where kind = 'group' and grp <> g1
     and (case when t >= 4 then fam = f1 else fam <> f1 end) group by grp order by random() limit 1;
  select array(select initcap(word) from wager_private.word_bank where kind = 'group' and grp = g1 order by random() limit 3) into same;
  select initcap(word) into odd from wager_private.word_bank where kind = 'group' and grp = g2 order by random() limit 1;
  return mc('Which word does not belong with the others?', odd, same);
end $$;

-- A is twice B. B is 7 more than C. C is 5. What is A?
create or replace function wager_private.lg_chain(t int) returns jsonb
language plpgsql volatile set search_path = wager_private, public, pg_temp as $$
declare
  steps int := case when t <= 2 then 2 when t <= 4 then 3 else 4 end;
  v text[] := array['A','B','C','D','E']; val int[]; stm text[] := '{}'; i int; k int; c int; cur int; g int;
begin
  val := array_fill(0, array[steps + 1]);
  val[steps + 1] := rnd(2, 12);
  stm := array[v[steps + 1] || ' is ' || val[steps + 1] || '.'];
  for i in reverse steps..1 loop
    cur := val[i + 1]; g := 0;
    loop
      g := g + 1; k := rnd(1, 5); c := rnd(2, 9);
      exit when (k = 5 and cur % 2 = 0) or (k = 2 and cur - c >= 1) or (k = 3 and cur <= 200) or (k = 4 and cur <= 100) or k = 1;
      if g > 20 then k := 1; exit; end if;
    end loop;
    if k = 1 then val[i] := cur + c; stm := (v[i] || ' is ' || c || ' more than ' || v[i + 1] || '.') || stm;
    elsif k = 2 then val[i] := cur - c; stm := (v[i] || ' is ' || c || ' less than ' || v[i + 1] || '.') || stm;
    elsif k = 3 then val[i] := cur * 2; stm := (v[i] || ' is twice ' || v[i + 1] || '.') || stm;
    elsif k = 4 then val[i] := cur * 3; stm := (v[i] || ' is three times ' || v[i + 1] || '.') || stm;
    else val[i] := cur / 2; stm := (v[i] || ' is half of ' || v[i + 1] || '.') || stm; end if;
  end loop;
  if t >= 4 then stm := shuffled(stm); end if;
  return mc(array_to_string(stm, ' ') || ' What is A?', val[1]::text, num_wrong(val[1], greatest(3, val[1] / 5), 0));
end $$;

create or replace function wager_private.lg_rate(t int) returns jsonb
language plpgsql volatile set search_path = wager_private, public, pg_temp as $$
declare it text := word('item'); p int; n1 int; n2 int; w1 int; d1 int; w2 int; total int;
begin
  if t >= 3 and random() < 0.5 then
    w1 := rnd(2, 6); d1 := rnd(2, 12); total := w1 * d1;
    select w into w2 from generate_series(2, least(total, 24)) w where total % w = 0 and w <> w1 order by random() limit 1;
    if w2 is not null then
      return mc(w1 || ' workers can paint a fence in ' || d1 || ' days. Working at the same rate, how many days would ' || w2 || ' workers need?',
                (total / w2)::text, array[(d1 * w2 / w1)::text] || num_wrong(total / w2, 3, 1));
    end if;
  end if;
  p := rnd(2, 4 + 2 * t); n1 := rnd(2, 6); loop n2 := rnd(2, 12); exit when n2 <> n1; end loop;
  return mc('If ' || n1 || ' ' || it || ' cost ' || (n1 * p) || ' coins, how much do ' || n2 || ' ' || it || ' cost?',
            (n2 * p)::text, array[(n1 * p + n2)::text] || num_wrong(n2 * p, greatest(3, p), 1));
end $$;

create or replace function wager_private.gen_logic(lvl int, seen text[]) returns jsonb
language plpgsql volatile set search_path = wager_private, public, pg_temp as $$
declare
  offs int[] := array[-1, 0, 0, 0, 0, 1, 1, 1, 2, 2];
  fams text[] := array['order','days','dir','syl','position','clock','cipher','weights','oddword','chain','rate'];
  used text[] := '{}'; items jsonb := '[]'; keys text[] := '{}'; i int; t int; fam text; it jsonb; key text; g int;
begin
  for i in 1..10 loop
    t := clamp(lvl + offs[i], 1, 6);
    g := 0;
    loop
      g := g + 1;
      fam := pick(fams);
      continue when fam = any(used) and g < 30;                     -- each family at most once per run while possible
      continue when fam in ('weights', 'chain') and t < 2 and g < 30;
      it := case fam
        when 'order' then lg_order(t) when 'days' then lg_days(t) when 'dir' then lg_dir(t) when 'syl' then lg_syl(t)
        when 'position' then lg_position(t) when 'clock' then lg_clock(t) when 'cipher' then lg_cipher(t)
        when 'weights' then lg_weights(t) when 'oddword' then lg_oddword(t) when 'chain' then lg_chain(t) else lg_rate(t) end;
      key := 'l:' || md5(it ->> 'prompt');
      exit when not (key = any(seen) or key = any(keys)) or g >= 40;
    end loop;
    used := used || fam; keys := keys || key;
    items := items || jsonb_build_array(it || jsonb_build_object('fam', fam, 'tier', t, 'secs', case when t <= 2 then 20 when t <= 4 then 25 else 35 end));
  end loop;
  return jsonb_build_object('items', items, 'keys', to_jsonb(keys));
end $$;

-- ---------------------------------------------------------------------
-- Knowledge quiz: bank + generated geography and chemistry questions
-- ---------------------------------------------------------------------

create or replace function wager_private.gen_trivia(lvl int, seen text[]) returns jsonb
language plpgsql volatile set search_path = wager_private, public, pg_temp as $$
declare
  plan int[] := case lvl when 1 then array[1,1,1,1,1,1,1,1,2,2,2,2]
                         when 2 then array[1,1,1,1,1,2,2,2,2,2,3,3]
                         when 3 then array[1,1,1,2,2,2,2,2,3,3,3,3]
                         when 4 then array[1,1,2,2,2,2,3,3,3,3,3,3]
                         else array[2,2,2,2,3,3,3,3,3,3,3,3] end;
  items jsonb := '[]'; keys text[] := '{}'; cats text[] := '{}'; capped text[]; i int; t int; src text; r numeric;
  tq wager_private.trivia; gq wager_private.geo; el wager_private.elements; it jsonb; key text; cat text; kind text;
begin
  for i in 1..12 loop
    t := plan[i]; it := null;
    select coalesce(array_agg(c), '{}') into capped from (select c from unnest(cats) c group by c having count(*) >= 3) x;
    r := random();
    src := case when r < 0.62 then 'bank' when r < 0.85 then 'geo' else 'element' end;
    if src = 'geo' and 'Geography' = any(capped) then src := 'bank'; end if;
    if src = 'element' and 'Science' = any(capped) then src := 'bank'; end if;

    if src = 'geo' then
      kind := pick(array['cap','cap','cap','capr','capr','cont']);
      select * into gq from wager_private.geo g
       where g.tier between t - 1 and t + 1 and (kind <> 'cont' or g.cont_q)
         and not ((kind || ':' || g.country) = any(keys))
         and not (('cap:' || g.country) = any(keys)) and not (('capr:' || g.country) = any(keys))
       order by staleness(seen, kind || ':' || g.country) desc, abs(g.tier - t), random() limit 1;
      if found then
        key := kind || ':' || gq.country; cat := 'Geography';
        if kind = 'cap' then
          it := mc('What is the capital of ' || gq.country || '?', gq.capital,
                   array(select capital from wager_private.geo where region = gq.region and country <> gq.country order by random() limit 3));
        elsif kind = 'capr' then
          it := mc(gq.capital || ' is the capital of which country?', initcap(left(gq.country, 1)) || substr(gq.country, 2),
                   array(select initcap(left(country, 1)) || substr(country, 2) from wager_private.geo where region = gq.region and country <> gq.country order by random() limit 3));
        else
          it := mc('On which continent is ' || gq.country || '?', gq.region,
                   array(select x from unnest(array['Europe','Asia','Africa','North America','South America','Oceania']) x where x <> gq.region));
        end if;
      end if;
    elsif src = 'element' then
      kind := pick(case when t = 1 then array['sym','sym','name','num'] else array['sym','sym','name'] end);
      select * into el from wager_private.elements e
       where e.tier between t - 1 and t + 1 and not (('el:' || e.symbol) = any(keys))
       order by staleness(seen, 'el' || kind || ':' || e.symbol) desc, abs(e.tier - t), random() limit 1;
      if found then
        key := 'el' || kind || ':' || el.symbol; keys := keys || ('el:' || el.symbol); cat := 'Science';
        if kind = 'sym' then
          it := mc('What is the chemical symbol for ' || lower(el.name) || '?', el.symbol,
                   array(select symbol from wager_private.elements where num <> el.num order by (left(symbol, 1) = left(el.symbol, 1) or left(symbol, 1) = upper(left(el.name, 1))) desc, random() limit 3));
        elsif kind = 'name' then
          it := mc('Which element has the chemical symbol ' || el.symbol || '?', el.name,
                   array(select name from wager_private.elements where num <> el.num order by (left(name, 1) = left(el.symbol, 1)) desc, random() limit 3));
        else
          it := mc('What is the atomic number of ' || lower(el.name) || '?', el.num::text, num_wrong(el.num, 3, 1));
        end if;
      end if;
    end if;

    if it is null then
      select * into tq from wager_private.trivia q
       where q.tier between t - 1 and t + 1 and not (('tq:' || q.id) = any(keys)) and not (q.cat = any(capped))
       order by staleness(seen, 'tq:' || q.id) desc, abs(q.tier - t), random() limit 1;
      if not found then
        select * into tq from wager_private.trivia q where not (('tq:' || q.id) = any(keys))
         order by staleness(seen, 'tq:' || q.id) desc, abs(q.tier - t), random() limit 1;
      end if;
      key := 'tq:' || tq.id; cat := tq.cat;
      it := mc(tq.q, tq.a, tq.w);
    end if;

    keys := keys || key; cats := cats || cat;
    items := items || jsonb_build_array(it || jsonb_build_object('cat', cat, 'tier', t, 'secs', 15));
  end loop;
  return jsonb_build_object('items', items, 'keys', to_jsonb(keys));
end $$;

-- ---------------------------------------------------------------------
-- Dispatcher (replaces the 0002 two-argument version)
-- ---------------------------------------------------------------------

create or replace function wager_private.generate_content(p_game text, p_level int, p_seen text[]) returns jsonb
language plpgsql volatile set search_path = wager_private, public, pg_temp as $$
declare lvl int := clamp(coalesce(p_level, 2), 1, 5); seen text[] := coalesce(p_seen, '{}'); c jsonb;
begin
  c := case p_game
    when 'reaction' then gen_reaction(lvl)
    when 'memory'   then gen_memory(lvl)
    when 'math'     then gen_math(lvl, seen)
    when 'typing'   then gen_typing(lvl, seen)
    when 'pattern'  then gen_pattern(lvl, seen)
    when 'logic'    then gen_logic(lvl, seen)
    when 'trivia'   then gen_trivia(lvl, seen)
  end;
  return c || jsonb_build_object('level', lvl);
end $$;

-- ---------------------------------------------------------------------
-- Attempt state, public views and step handlers
-- ---------------------------------------------------------------------

create or replace function wager_private.initial_state(p_game text) returns jsonb
language sql stable as $$
  select case
    when p_game = 'math'    then jsonb_build_object('next', 0, 'score', 0, 'streak', 0, 'best_streak', 0, 'correct', 0, 'wrong', 0)
    when p_game = 'pattern' then jsonb_build_object('next', 0, 'correct', 0)
    when p_game = 'memory'  then jsonb_build_object('len', 3, 'lives', 2, 'tries', 0, 'sum', 0, 'best', 0, 'correct', 0, 'total', 0, 'shown_at', now())
    when p_game in ('logic', 'trivia') then jsonb_build_object('next', 0, 'correct', 0, 'points', 0, 'time_ms', 0, 'answered', 0, 'shown_at', now())
    else '{}'::jsonb end;
$$;

create or replace function wager_private.math_public(c jsonb, i int) returns jsonb
language sql immutable as $$
  select case when i < jsonb_array_length(c -> 'problems') then
    jsonb_build_object('i', i, 'q', c -> 'problems' -> i -> 'q', 't', c -> 'problems' -> i -> 't',
                       'len', length((c -> 'problems' -> i ->> 'ans')))
  end;
$$;

create or replace function wager_private.quiz_public(c jsonb, i int) returns jsonb
language sql immutable as $$
  select case when i < jsonb_array_length(c -> 'items') then (c -> 'items' -> i) - 'ans' || jsonb_build_object('i', i) end;
$$;

create or replace function wager_private.public_view(p_game text, c jsonb, st jsonb) returns jsonb
language plpgsql stable set search_path = wager_private, public, pg_temp as $$
declare len int; v jsonb;
begin
  if p_game in ('reaction', 'typing') then v := c - 'keys';
  elsif p_game = 'math' then
    v := jsonb_build_object('duration_s', c -> 'duration_s', 'problem', math_public(c, (st ->> 'next')::int),
                            'score', (st ->> 'score')::int, 'streak', (st ->> 'streak')::int, 'correct', (st ->> 'correct')::int);
  elsif p_game = 'pattern' then
    v := jsonb_build_object('total', jsonb_array_length(c -> 'puzzles'), 'correct', (st ->> 'correct')::int,
                            'puzzle', pattern_public(c, (st ->> 'next')::int));
  elsif p_game = 'memory' then
    len := (st ->> 'len')::int;
    v := jsonb_build_object('mode', c -> 'mode', 'cols', c -> 'cols', 'pool', c -> 'pool', 'show_ms', c -> 'show_ms',
      'lives', (st ->> 'lives')::int, 'len', len, 'score', least(1000, (st ->> 'sum')::int * 14),
      'seq', case when len <= 12 and (st ->> 'lives')::int > 0 then c -> 'seqs' -> (len - 3) -> ((st ->> 'tries')::int) end);
  elsif p_game in ('logic', 'trivia') then
    v := jsonb_build_object('total', jsonb_array_length(c -> 'items'), 'correct', (st ->> 'correct')::int,
                            'points', (st ->> 'points')::int, 'reveal_ms', 900, 'item', quiz_public(c, (st ->> 'next')::int));
  end if;
  return v || jsonb_build_object('level', coalesce(c -> 'level', '2'::jsonb));
end $$;

create or replace function wager_private.step_math(c jsonb, st jsonb, started timestamptz, p jsonb) returns jsonb
language plpgsql volatile set search_path = wager_private, public, pg_temp as $$
declare i int; v int; ans int; ok boolean; streak int; score int; prob jsonb;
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
    score := score + 20 + 4 * coalesce((prob ->> 't')::int, 2) + least(streak - 1, 5) * 2;   -- 26–58 per answer; harder tiers are worth more
    st := jsonb_set(st, '{correct}', to_jsonb((st ->> 'correct')::int + 1));
  else
    streak := 0; score := score - 10;
    st := jsonb_set(st, '{wrong}', to_jsonb((st ->> 'wrong')::int + 1));
  end if;
  st := st || jsonb_build_object('next', i + 1, 'streak', streak, 'score', score,
                                 'best_streak', greatest((st ->> 'best_streak')::int, streak), 'last_at', now());
  return jsonb_build_object('correct', ok, 'answer', ans, 'score', greatest(score, 0), 'streak', streak,
                            'next', math_public(c, i + 1), 'state', st);
end $$;

-- Logic and Knowledge: one question at a time, each on its own server-timed clock.
create or replace function wager_private.step_quiz(c jsonb, st jsonb, started timestamptz, p jsonb) returns jsonb
language plpgsql volatile set search_path = wager_private, public, pg_temp as $$
declare
  i int; ch text; total int := jsonb_array_length(c -> 'items'); it jsonb; el numeric; lim numeric; ok boolean; timed boolean;
  pts int := 0; budget numeric;
begin
  if coalesce(p ->> 'i', '') !~ '^\d{1,2}$' or coalesce(p ->> 'choice', '') !~ '^([0-3]|x)$' then raise exception 'invalid_input'; end if;
  i := (p ->> 'i')::int; ch := p ->> 'choice';
  if i <> (st ->> 'next')::int or i >= total then raise exception 'out_of_order'; end if;
  select coalesce(sum((x ->> 'secs')::int), 0) into budget from jsonb_array_elements(c -> 'items') x;
  if now() > started + make_interval(secs => budget + total * 2 + 15) then return jsonb_build_object('expired', true, 'state', st); end if;
  it := c -> 'items' -> i;
  el := extract(epoch from now() - (st ->> 'shown_at')::timestamptz) * 1000;
  lim := (it ->> 'secs')::int * 1000;
  if ch <> 'x' and el < 250 then raise exception 'too_fast'; end if;
  timed := ch = 'x' or el > lim + 1500;
  ok := case when timed then false else ch::int = (it ->> 'ans')::int end;
  if ok then pts := 60 + round(23 * greatest(0, 1 - el / lim)); end if;
  st := st || jsonb_build_object('next', i + 1, 'correct', (st ->> 'correct')::int + ok::int, 'points', (st ->> 'points')::int + pts,
                                 'time_ms', (st ->> 'time_ms')::numeric + greatest(0, least(el, lim)), 'answered', (st ->> 'answered')::int + 1,
                                 'shown_at', now() + interval '900 milliseconds');
  return jsonb_build_object('correct', ok, 'timed_out', timed, 'ans', (it ->> 'ans')::int, 'gained', pts,
    'points', (st ->> 'points')::int, 'correct_count', (st ->> 'correct')::int, 'done', i + 1 >= total,
    'next', quiz_public(c, i + 1), 'state', st);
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
  elsif m.game_id in ('logic', 'trivia') and p_action = 'answer' then res := wager_private.step_quiz(c, st, a.started_at, coalesce(p_data, '{}'));
  else raise exception 'invalid_action';
  end if;

  update wager_private.attempt_state set state = res -> 'state' where match_id = m.id and user_id = uid;
  return res - 'state';
end $$;

-- ---------------------------------------------------------------------
-- Final scoring and headlines (adds Logic and Knowledge)
-- ---------------------------------------------------------------------

create or replace function wager_private.score_attempt(p_game text, c jsonb, st jsonb, p jsonb, elapsed_ms numeric) returns jsonb
language plpgsql volatile set search_path = wager_private, public, pg_temp as $$
declare
  score int := 0; details jsonb; flag text;
  times jsonb; t jsonb; v int; total int := 0; fs int := 0; best int; valid_wait int := 0; avg int; k int;
  txt text; typed text; ks int; errs int; correct_chars int := 0; wrong_final int; secs numeric; wpm int; acc numeric;
  correct int; bonus int; n_items int; answered int;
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
      if flag is null and elapsed_ms < valid_wait + (total - fs * 500) + 4 * 1000 - 2500 then flag := 'timing_mismatch'; end if;
      if elapsed_ms > 75000 then flag := coalesce(flag, 'late'); end if;
      if flag is null then score := round(greatest(0, least(1000, (520 - avg) * 2.8))); end if;
    end if;
    details := jsonb_build_object('avg_ms', avg, 'best_ms', best, 'false_starts', fs, 'stats', jsonb_build_array(
      jsonb_build_object('label', 'Average', 'value', coalesce(avg::text || ' ms', '—')),
      jsonb_build_object('label', 'Fastest', 'value', coalesce(best::text || ' ms', '—')),
      jsonb_build_object('label', 'False starts', 'value', fs),
      jsonb_build_object('label', 'Level', 'value', coalesce(c ->> 'level', '—'))));

  elsif p_game = 'memory' then
    score := least(1000, (st ->> 'sum')::int * 14);
    details := jsonb_build_object('longest', (st ->> 'best')::int, 'stats', jsonb_build_array(
      jsonb_build_object('label', 'Longest', 'value', case when (st ->> 'best')::int > 0 then (st ->> 'best') else '—' end),
      jsonb_build_object('label', 'Accuracy', 'value', case when (st ->> 'total')::int > 0 then round(100.0 * (st ->> 'correct')::int / (st ->> 'total')::int)::text || '%' else '—' end),
      jsonb_build_object('label', 'Items recalled', 'value', (st ->> 'correct')::int),
      jsonb_build_object('label', 'Level', 'value', coalesce(c ->> 'level', '—'))));

  elsif p_game = 'math' then
    score := greatest(0, least(1000, (st ->> 'score')::int));
    details := jsonb_build_object('correct', (st ->> 'correct')::int, 'stats', jsonb_build_array(
      jsonb_build_object('label', 'Correct', 'value', (st ->> 'correct')::int),
      jsonb_build_object('label', 'Accuracy', 'value', case when (st ->> 'correct')::int + (st ->> 'wrong')::int > 0
        then round(100.0 * (st ->> 'correct')::int / ((st ->> 'correct')::int + (st ->> 'wrong')::int))::text || '%' else '—' end),
      jsonb_build_object('label', 'Best streak', 'value', (st ->> 'best_streak')::int),
      jsonb_build_object('label', 'Level', 'value', coalesce(c ->> 'level', '—'))));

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
      jsonb_build_object('label', 'Time', 'value', round(least(secs, 240), 1) || 's'),
      jsonb_build_object('label', 'Time bonus', 'value', '+' || bonus),
      jsonb_build_object('label', 'Level', 'value', coalesce(c ->> 'level', '—'))));

  elsif p_game in ('logic', 'trivia') then
    correct := (st ->> 'correct')::int; n_items := jsonb_array_length(c -> 'items'); answered := (st ->> 'answered')::int;
    score := least(1000, (st ->> 'points')::int);
    details := jsonb_build_object('solved', correct, 'total', n_items, 'stats', jsonb_build_array(
      jsonb_build_object('label', 'Correct', 'value', correct || '/' || n_items),
      jsonb_build_object('label', 'Accuracy', 'value', round(100.0 * correct / greatest(n_items, 1)) || '%'),
      jsonb_build_object('label', 'Avg. answer', 'value', case when answered > 0 then round((st ->> 'time_ms')::numeric / answered / 1000, 1) || 's' else '—' end),
      jsonb_build_object('label', 'Level', 'value', coalesce(c ->> 'level', '—'))));
  end if;

  if flag is not null then details := details || jsonb_build_object('flag', flag); score := 0; end if;
  return jsonb_build_object('score', score, 'details', details);
end $$;

create or replace function wager_private.headline(p_game text, d jsonb) returns text
language sql immutable as $$
  select case
    when d ? 'flag' then 'Run rejected by server validation (' || (d ->> 'flag') || ')'
    when p_game = 'reaction' then coalesce((d ->> 'avg_ms') || ' ms average', 'Reaction run complete')
    when p_game = 'memory'   then case when (d ->> 'longest')::int > 0 then 'Longest sequence: ' || (d ->> 'longest') else 'No sequence completed' end
    when p_game = 'math'     then (d ->> 'correct') || ' correct in 60 seconds'
    when p_game = 'typing'   then (d ->> 'wpm') || ' WPM at ' || (d ->> 'accuracy') || '% accuracy'
    when p_game = 'pattern'  then (d ->> 'solved') || '/10 puzzles solved'
    when p_game = 'logic'    then (d ->> 'solved') || '/' || (d ->> 'total') || ' logic puzzles solved'
    when p_game = 'trivia'   then (d ->> 'solved') || '/' || (d ->> 'total') || ' questions answered correctly'
    else 'Run complete' end;
$$;

-- Nothing in wager_private is callable through the API.
revoke execute on all functions in schema wager_private from public, anon, authenticated;
