/* WAGER — game session wrapper (lobby → countdown → rounds → results), Quick Match, Challenges */
(function (W) {
  const P = (W.Pages = W.Pages || {});
  const S = () => W.Store.get();
  const icon = W.icon;
  const STAKES = [0, 100, 250, 500, 1000, 2500];
  const elo = (me, opp, score) => Math.round(24 * (score - 1 / (1 + 10 ** ((opp - me) / 400))));

  W.pendingChallenge = null;
  try { W.pendingChallenge = JSON.parse(sessionStorage.getItem('wager.pending') || 'null'); } catch (e) { /* ignore */ }
  W.setPending = (c) => { W.pendingChallenge = c; try { c ? sessionStorage.setItem('wager.pending', JSON.stringify(c)) : sessionStorage.removeItem('wager.pending'); } catch (e) { /* ignore */ } };

  /* ======================= PLAY PAGE ======================= */
  P.play = (params, q) => {
    const g = W.game(params.id);
    if (!g) return P.notFound();
    const col = W.CATS[g.cat].color;
    if (!g.playable) return comingSoon(g);

    /* ---- Build match context ---- */
    const ctx = { mode: 'free', stake: 0, difficulty: g.difficulty === 3 ? 2 : 2, rounds: 1, opp: null, label: '' };
    let err = null;
    if (q.tournament) {
      const t = W.tournament(q.tournament), mine = t && S().tournaments[t.id];
      if (!t || t.game !== g.id) err = 'Tournament not found.';
      else if (!mine) err = 'You are not registered for this tournament.';
      else if (W.tStatus(t) !== 'live') err = 'This tournament is not live.';
      else if (mine.scores.length >= t.attempts) err = 'You have used all your attempts.';
      else Object.assign(ctx, { mode: 'tournament', t, difficulty: 2, label: t.name });
    } else if (q.challenge) {
      const c = W.SEED_CHALLENGES.find((x) => x.id === q.challenge);
      if (!c || c.game !== g.id) err = 'Challenge not found.';
      else if (S().accepted[c.id]) err = 'You have already played this challenge.';
      else {
        const nc = W.normChallenge(c);
        Object.assign(ctx, { mode: 'challenge', c: nc, stake: c.stake, difficulty: c.difficulty, rounds: c.format === 'bo3' ? 3 : 1, label: c.title, opp: { name: nc.creatorName, rating: nc.creatorRating, hue: nc.creatorHue, country: W.player(c.creator).country } });
      }
    } else if (q.create) {
      const d = W.pendingChallenge;
      if (!d || d.game !== g.id) err = 'No challenge draft found. Create one from the Challenges page.';
      else Object.assign(ctx, { mode: 'create', draft: d, stake: d.stake, difficulty: d.difficulty, rounds: d.format === 'bo3' ? 3 : 1, label: d.title });
    } else if (q.oppName) {
      Object.assign(ctx, { mode: 'ranked', stake: Math.max(0, +q.stake || 0), difficulty: +q.diff || 2, opp: { name: q.oppName, rating: +q.oppRating || 1500, hue: +q.oppHue || 120, country: q.oppCountry || 'US' } });
    }

    let mod = null, phase = 'lobby', escrowed = false, finished = false, root, stage, timers = [];
    let choice = { mode: q.mode === 'practice' ? 'practice' : 'ranked', stake: 100, difficulty: ctx.difficulty };
    let roundScores = [], oppRounds = [], lastResult = null, roundResults = [];
    const later = (fn, ms) => { const id = setTimeout(fn, ms); timers.push(id); return id; };
    const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };

    const sideHtml = () => {
      const gs = W.Store.gameStats(g.id);
      const top = W.PLAYERS.map((p) => ({ p, s: W.playerBest(p, g.id, 'daily') })).sort((a, b) => b.s - a.s).slice(0, 5);
      return `
        <div class="card side-card"><h4>${icon('info', 16)}How to play</h4><ul class="rules">${g.rules.map((r) => `<li>${r}</li>`).join('')}</ul></div>
        <div class="card side-card"><h4>${icon('user', 16)}Your stats</h4>
          <div class="kv"><span>Personal best</span><b class="${gs.best ? 'lime' : ''}">${gs.best || '—'}</b></div>
          <div class="kv"><span>Matches played</span><b>${gs.played}</b></div>
          <div class="kv"><span>Competitive win rate</span><b>${gs.comp ? Math.round(gs.winRate * 100) + '%' : '—'}</b></div>
          <div class="kv"><span>Average score</span><b>${gs.avg || '—'}</b></div>
        </div>
        <div class="card side-card"><h4>${icon('trophy', 16)}Top scores today</h4>
          ${top.map((x, i) => `<div class="kv"><span style="display:flex;align-items:center;gap:8px;color:var(--text)"><span class="rank-n" style="width:16px">${i + 1}</span>${W.avatar(x.p.name, 24, x.p.hue)}${x.p.name}</span><b class="mono">${x.s}</b></div>`).join('')}
        </div>`;
    };

    /* ---- Lobby ---- */
    function renderLobby() {
      phase = 'lobby';
      const u = S().user;
      let body = '';
      const diffSeg = (locked) => `<div class="field"><span class="label">Difficulty${locked ? ' (set by host)' : ''}</span><div class="seg" data-diffseg>${[1, 2, 3].map((d) => `<button data-d="${d}" class="${choice.difficulty === d ? 'on' : ''}" ${locked ? 'disabled' : ''}>${W.diff(d)}</button>`).join('')}</div></div>`;
      const vs = (opp, mid) => `<div class="vs-block"><div class="vs-side">${W.avatar(u.name, 60, u.hue)}<b>${W.esc(u.name)}</b><small>${W.fmt(u.rating)} · ${W.tier(u.rating).name}</small></div><div class="vs-mid">VS${mid ? `<small>${mid}</small>` : ''}</div><div class="vs-side">${opp ? `${W.avatar(opp.name, 60, opp.hue)}<b>${W.esc(opp.name)}</b><small>${W.fmt(opp.rating)} · ${W.tier(opp.rating).name}</small>` : `<span class="avatar" style="--s:60px;--h:0;background:var(--card3)">?</span><b>Matched opponent</b><small>±150 rating</small>`}</div></div>`;

      if (err) {
        body = `<div class="lobby-title">${icon('info', 40, 'gold')}<h2>Can't start this match</h2><p>${err}</p></div><div style="display:flex;gap:10px;justify-content:center"><a class="btn btn-primary" href="#/play/${g.id}">Play ${g.name}</a><a class="btn btn-ghost" href="#/">Home</a></div>`;
      } else if (ctx.mode === 'free') {
        const ranked = choice.mode === 'ranked';
        body = `
          <div class="lobby-title"><span class="pill cat" style="--c:${col}">${icon(g.icon, 12)}${g.cat}</span><h2>${g.name}</h2><p>${g.desc}</p></div>
          <div class="mode-cards">
            <button class="mode-card ${!ranked ? 'on' : ''}" data-mode="practice">${icon('refresh', 22)}<b>Practice</b><small>Warm up solo. No points, no rating change.</small></button>
            <button class="mode-card ${ranked ? 'on' : ''}" data-mode="ranked">${icon('swords', 22)}<b>Ranked match</b><small>Face a matched opponent. Win their stake.</small></button>
          </div>
          ${ranked ? `<div class="field"><span class="label">Stake (virtual points)</span><div class="stake-row">${STAKES.map((s) => `<button data-stake="${s}" class="${choice.stake === s ? 'on' : ''}" ${s > u.balance ? 'disabled' : ''}>${s ? '<span class="coin"></span>' + W.compact(s) : 'Friendly'}</button>`).join('')}</div></div>` : ''}
          ${diffSeg(false)}
          ${ranked ? vs(null, choice.stake ? 'Pot ' + W.fmt(choice.stake * 2) : 'Friendly') : ''}
          <button class="btn btn-primary btn-lg btn-block" data-start>${icon('play', 16)}${ranked ? (choice.stake ? `Find opponent · stake ${W.fmt(choice.stake)}` : 'Find opponent') : 'Start practice'}</button>
          ${ranked ? `<div class="lobby-note">${icon('shield', 16)}<span>Your stake is held in escrow during the match. Leaving mid-game counts as a forfeit. Points are virtual and have no cash value.</span></div>` : ''}`;
      } else if (ctx.mode === 'ranked') {
        body = `<div class="lobby-title"><span class="pill lime">${icon('zap', 12)}Opponent found</span><h2>${g.name}</h2><p>${ctx.stake ? `Stake ${W.fmt(ctx.stake)} · winner takes ${W.fmt(ctx.stake * 2)}` : 'Friendly match · rating only'}</p></div>
          ${vs(ctx.opp, ctx.stake ? 'Pot ' + W.fmt(ctx.stake * 2) : 'Friendly')}
          <button class="btn btn-primary btn-lg btn-block" data-start>${icon('play', 16)}Start match</button>
          <div class="lobby-note">${icon('shield', 16)}<span>Leaving mid-game counts as a forfeit.</span></div>`;
      } else if (ctx.mode === 'challenge') {
        const c = ctx.c, pot = c.format === 'lobby' ? c.stake * (c.entrants + 1) : c.stake * 2;
        body = `<div class="lobby-title"><span class="pill">${icon(W.FORMATS[c.format].icon, 12)}${W.FORMATS[c.format].name}</span><h2>${W.esc(c.title)}</h2><p>${W.esc(c.desc)}</p></div>
          ${vs(ctx.opp, 'Pot ' + W.fmt(pot))}
          ${diffSeg(true)}
          <div class="lobby-note">${icon('eye', 16)}<span>${c.format === 'bo3' ? 'Three rounds against the host’s recorded scores — win two to take the pot.' : c.format === 'lobby' ? `You’re competing against ${c.entrants} entrant scores. Top score takes the pot.` : 'The host’s score stays hidden until you finish.'} Entry of ${W.fmt(c.stake)} points is held in escrow.</span></div>
          <button class="btn btn-primary btn-lg btn-block" data-start ${S().user.balance < c.stake ? 'disabled' : ''}>${icon('swords', 16)}Accept & play · ${W.fmt(c.stake)}</button>`;
      } else if (ctx.mode === 'create') {
        const d = ctx.draft;
        body = `<div class="lobby-title"><span class="pill lime">${icon('plus', 12)}New challenge</span><h2>Set your benchmark</h2><p>Play ${ctx.rounds > 1 ? 'three rounds' : 'one round'} of ${g.name} to set the score${ctx.rounds > 1 ? 's' : ''} challengers must beat. Your challenge goes live as soon as you finish.</p></div>
          <div class="card card-pad"><div class="kv"><span>Title</span><b>${W.esc(d.title)}</b></div><div class="kv"><span>Format</span><b>${W.FORMATS[d.format].name}</b></div><div class="kv"><span>Difficulty</span><b>${W.DIFF[d.difficulty]}</b></div><div class="kv"><span>Entry</span><b>${W.pts(d.stake)}</b></div></div>
          <button class="btn btn-primary btn-lg btn-block" data-start>${icon('play', 16)}Play benchmark · escrow ${W.fmt(d.stake)}</button>`;
      } else if (ctx.mode === 'tournament') {
        const t = ctx.t, mine = S().tournaments[t.id];
        body = `<div class="lobby-title"><span class="pill gold">${icon('trophy', 12)}Tournament attempt</span><h2>${t.name}</h2><p>Attempt ${mine.scores.length + 1} of ${t.attempts}. Your best score counts toward the standings.</p></div>
          <div class="card card-pad"><div class="kv"><span>Current best</span><b class="lime">${mine.scores.length ? Math.max(...mine.scores) : '—'}</b></div><div class="kv"><span>Prize pool</span><b>${W.pts(t.prize)}</b></div><div class="kv"><span>Difficulty</span><b>Medium</b></div></div>
          <button class="btn btn-gold btn-lg btn-block" data-start>${icon('play', 16)}Start attempt</button>`;
      }
      stage.innerHTML = `<div class="stage-center"><div class="lobby">${body}</div></div>`;
    }

    /* ---- Flow ---- */
    function start() {
      const u = S().user;
      if (ctx.mode === 'free' && choice.mode === 'ranked') {
        if (choice.stake > u.balance) return W.toast('Not enough points for that stake.', 'error');
        ctx.mode = 'ranked'; ctx.stake = choice.stake; ctx.difficulty = choice.difficulty; ctx.opp = W.makeOpponent(u.rating);
        return searching();
      }
      if (ctx.mode === 'free') { ctx.mode = 'practice'; ctx.difficulty = choice.difficulty; }
      begin();
    }
    function searching() {
      phase = 'search';
      stage.innerHTML = `<div class="stage-center"><div class="radar"><div class="sweep"></div><span class="blip" style="left:30%;top:28%"></span><span class="blip" style="left:68%;top:60%;animation-delay:.7s"></span><div class="center">${W.avatar(S().user.name, 56, S().user.hue)}</div></div><h2 style="font-size:22px">Finding an opponent…</h2><p class="muted">Matching within ±150 of your ${W.fmt(S().user.rating)} rating</p></div>`;
      later(() => {
        const o = ctx.opp, u = S().user;
        stage.innerHTML = `<div class="stage-center"><div class="lobby"><div class="lobby-title"><span class="pill lime">${icon('check', 12)}Opponent found</span></div><div class="vs-block"><div class="vs-side">${W.avatar(u.name, 60, u.hue)}<b>${W.esc(u.name)}</b><small>${W.fmt(u.rating)}</small></div><div class="vs-mid">VS<small>${ctx.stake ? 'Pot ' + W.fmt(ctx.stake * 2) : 'Friendly'}</small></div><div class="vs-side">${W.avatar(o.name, 60, o.hue)}<b>${W.esc(o.name)}</b><small>${W.fmt(o.rating)} · ${o.country}</small></div></div></div></div>`;
        W.beep(740, 0.1, 'triangle', 0.04);
        later(begin, 1500);
      }, W.rand(1500, 2800));
    }
    function begin() {
      const u = S().user;
      if (ctx.stake > 0 && !escrowed) {
        if (u.balance < ctx.stake) return W.toast('Not enough points.', 'error');
        W.Store.balance(-ctx.stake, (ctx.mode === 'create' ? 'Escrow: ' : 'Stake: ') + (ctx.label || g.name));
        escrowed = true;
      }
      if (ctx.mode === 'ranked') oppRounds = [W.skillScore(ctx.opp.rating)];
      if (ctx.mode === 'challenge') oppRounds = ctx.c.format === 'lobby' ? [Math.max(ctx.c.creatorRounds[0], ...ctx.c.lobbyScores)] : ctx.c.creatorRounds.slice();
      roundScores = []; roundResults = [];
      runRound(0);
    }
    function runRound(i) {
      phase = 'countdown';
      let n = 3;
      const tick = () => {
        if (n === 0) return play(i);
        stage.innerHTML = `<div class="stage-center">${ctx.rounds > 1 ? `<span class="pill">Round ${i + 1} of ${ctx.rounds}</span>` : ''}<div class="countdown" key="${n}">${n}</div><p class="muted">Get ready…</p></div>`;
        W.beep(n === 1 ? 660 : 520, 0.09, 'sine', 0.05);
        n--;
        later(tick, 800);
      };
      tick();
    }
    function play(i) {
      phase = 'playing';
      stage.innerHTML = '<div data-game style="flex:1;display:flex;flex-direction:column"></div>';
      const host = stage.querySelector('[data-game]');
      mod = W.GameModules[g.id](host, {
        difficulty: ctx.difficulty,
        onFinish: (res) => {
          if (mod) { mod.destroy(); mod = null; }
          roundScores.push(res.score); roundResults.push(res); lastResult = res;
          if (i + 1 < ctx.rounds) interRound(i); else later(showResult, 350);
        },
      });
    }
    function interRound(i) {
      phase = 'round';
      const me = roundScores[i], op = oppRounds[i];
      const vsLine = op != null ? `<div class="round-dots">${roundScores.map((s, k) => `<span class="${oppRounds[k] != null ? (s > oppRounds[k] ? 'w' : s < oppRounds[k] ? 'l' : '') : ''}">R${k + 1}<b>${s}${oppRounds[k] != null ? ' – ' + oppRounds[k] : ''}</b></span>`).join('')}</div>` : '';
      stage.innerHTML = `<div class="stage-center"><span class="pill">Round ${i + 1} complete</span><div class="res-score">${me}</div><p class="muted">${lastResult.headline}${op != null ? ` · ${ctx.opp ? W.esc(ctx.opp.name) : 'Opponent'} scored ${op}` : ''}</p>${vsLine}<button class="btn btn-primary btn-lg" data-next>${icon('play', 16)}Next round</button></div>`;
      stage.querySelector('[data-next]').onclick = () => runRound(i + 1);
    }

    function showResult() {
      phase = 'result'; finished = true;
      const u = S().user, prevBest = W.Store.best(g.id);
      const score = ctx.rounds > 1 ? Math.round(roundScores.reduce((a, b) => a + b, 0) / roundScores.length) : roundScores[0];
      let result = 'practice', delta = 0, ratingDelta = 0, oppScore = null, banner = 'RUN COMPLETE', sub = lastResult.headline, modeLabel = 'Practice';
      const t = ctx.t;

      if (ctx.mode === 'ranked' || ctx.mode === 'challenge') {
        modeLabel = ctx.mode === 'ranked' ? (ctx.stake ? 'Ranked' : 'Friendly') : W.FORMATS[ctx.c.format].name;
        let outcome;
        if (ctx.rounds > 1) {
          const w = roundScores.filter((s, k) => s > oppRounds[k]).length, l = roundScores.filter((s, k) => s < oppRounds[k]).length;
          outcome = w > l ? 1 : w < l ? 0 : 0.5;
          oppScore = Math.round(oppRounds.reduce((a, b) => a + b, 0) / oppRounds.length);
          sub = `Rounds won ${w}–${l}`;
        } else {
          oppScore = oppRounds[0];
          outcome = score > oppScore ? 1 : score < oppScore ? 0 : 0.5;
        }
        result = outcome === 1 ? 'win' : outcome === 0 ? 'loss' : 'draw';
        const pot = ctx.mode === 'challenge' && ctx.c.format === 'lobby' ? ctx.stake * (ctx.c.entrants + 1) : ctx.stake * 2;
        if (result === 'win') { W.Store.balance(pot, 'Won: ' + (ctx.label || g.name)); delta = pot - ctx.stake; }
        else if (result === 'draw') { W.Store.balance(ctx.stake, 'Refund (draw): ' + (ctx.label || g.name)); delta = 0; }
        else delta = -ctx.stake;
        ratingDelta = elo(u.rating, ctx.opp.rating, outcome);
        banner = { win: 'VICTORY', loss: 'DEFEAT', draw: 'DRAW' }[result];
        if (ctx.mode === 'challenge') {
          S().accepted[ctx.c.id] = { result, score, ts: Date.now() };
          if (result === 'win') W.Store.notify(`You beat <b>${W.esc(ctx.opp.name)}</b> in “${W.esc(ctx.c.title)}” and won <b>${W.fmt(pot)}</b> points.`, 'trophy');
        }
      } else if (ctx.mode === 'tournament') {
        result = 'entry'; modeLabel = 'Tournament';
        S().tournaments[t.id].scores.push(score);
        banner = 'ATTEMPT SUBMITTED';
        const best = Math.max(...S().tournaments[t.id].scores);
        sub = `Your best in ${t.name}: ${best}`;
      } else if (ctx.mode === 'create') {
        result = 'entry'; modeLabel = 'Benchmark';
        const d = ctx.draft;
        const ch = Object.assign({}, d, { id: 'u' + Date.now().toString(36), creator: 'me', creatorRounds: roundScores.slice(), status: 'open', created: Date.now(), resolveAt: Date.now() + W.rand(25000, 70000), expires: Date.now() + d.hours * 36e5 });
        S().myChallenges.unshift(ch);
        W.setPending(null);
        banner = 'CHALLENGE LIVE';
        sub = `Challengers must beat ${ctx.rounds > 1 ? 'your round scores' : 'your score of ' + score}`;
        W.Store.notify(`Your challenge <b>${W.esc(d.title)}</b> is live. We'll let you know when someone accepts.`, 'swords');
      }

      const m = W.Store.record({ game: g.id, mode: ctx.mode === 'create' ? 'challenge' : ctx.mode, modeLabel, score, oppScore, oppName: ctx.opp ? ctx.opp.name : null, oppHue: ctx.opp ? ctx.opp.hue : null, result, stake: ctx.stake, delta, ratingDelta, stats: lastResult.stats });
      const isPB = score > prevBest && prevBest > 0;
      const cls = result === 'win' ? 'win' : result === 'loss' ? 'loss' : result === 'draw' ? 'draw' : 'neutral';
      const maxBar = Math.max(score, oppScore || 0, 1);

      let actions = '';
      if (ctx.mode === 'practice') actions = `<button class="btn btn-primary" data-again>${icon('refresh', 16)}Play again</button><button class="btn btn-ghost" data-ranked>${icon('swords', 16)}Play ranked</button>`;
      else if (ctx.mode === 'ranked') actions = `<button class="btn btn-primary" data-rematch>${icon('refresh', 16)}Rematch</button><button class="btn btn-ghost" data-newopp>${icon('users', 16)}New opponent</button>`;
      else if (ctx.mode === 'challenge') actions = `<a class="btn btn-primary" href="#/challenges">${icon('swords', 16)}More challenges</a>`;
      else if (ctx.mode === 'create') actions = `<a class="btn btn-primary" href="#/challenges?tab=mine">${icon('swords', 16)}View my challenges</a>`;
      else if (ctx.mode === 'tournament') {
        const left = t.attempts - S().tournaments[t.id].scores.length;
        actions = `${left > 0 ? `<a class="btn btn-gold" href="#/play/${g.id}?tournament=${t.id}&r=${Date.now()}">${icon('refresh', 16)}Attempt again (${left} left)</a>` : ''}<a class="btn btn-ghost" href="#/tournaments/${t.id}">${icon('trophy', 16)}View standings</a>`;
      }
      actions += `<a class="btn btn-ghost" href="#/games">${icon('grid', 16)}All games</a>`;

      stage.innerHTML = `
        <div class="stage-center"><div class="res">
          <div class="res-banner ${cls}">${banner}</div>
          <div class="res-sub">${sub}</div>
          ${isPB ? `<span class="pb">${icon('star', 13)}New personal best</span>` : ''}
          <div class="res-score-lbl">${ctx.rounds > 1 ? 'Average score' : 'Your score'}</div>
          <div class="res-score" data-score>0</div>
          ${oppScore != null ? `<div class="cmp">
            <div class="cmp-row"><span class="who">${W.avatar(u.name, 24, u.hue)}<span>You</span></span><div class="bar"><i data-w="${(score / maxBar) * 100}"></i></div><b>${score}</b></div>
            <div class="cmp-row opp"><span class="who">${W.avatar(ctx.opp.name, 24, ctx.opp.hue)}<span>${W.esc(ctx.mode === 'challenge' && ctx.c.format === 'lobby' ? 'Lobby best' : ctx.opp.name)}</span></span><div class="bar"><i data-w="${(oppScore / maxBar) * 100}"></i></div><b>${oppScore}</b></div>
          </div>` : ''}
          ${ctx.rounds > 1 ? `<div class="round-dots">${roundScores.map((s, k) => `<span class="${oppRounds[k] != null ? (s > oppRounds[k] ? 'w' : s < oppRounds[k] ? 'l' : '') : ''}">Round ${k + 1}<b>${s}${oppRounds[k] != null ? ' – ' + oppRounds[k] : ''}</b></span>`).join('')}</div>` : ''}
          <div class="res-stats">${lastResult.stats.map((s) => `<div class="res-stat"><small>${s.label}</small><b>${s.value}</b></div>`).join('')}</div>
          <div class="res-rewards">
            ${ctx.stake && (ctx.mode === 'ranked' || ctx.mode === 'challenge') ? `<span class="reward"><span class="coin"></span>${W.delta(delta)}<small>points</small></span>` : ''}
            ${ratingDelta ? `<span class="reward">${icon('chart', 16)}${W.delta(ratingDelta)}<small>rating</small></span>` : ''}
            <span class="reward">${icon('sparkle', 16, 'gold')}<span class="gold">+${m.xp}</span><small>XP</small></span>
          </div>
          <div class="res-actions">${actions}</div>
        </div></div>`;
      W.countUp(stage.querySelector('[data-score]'), score);
      const side = root.querySelector('.side-stack'); if (side) side.innerHTML = sideHtml();
      requestAnimationFrame(() => setTimeout(() => stage.querySelectorAll('.cmp-row .bar i').forEach((b) => (b.style.width = b.dataset.w + '%')), 60));
      if (result === 'win') { W.confetti(root.querySelector('.stage')); W.beep(660, 0.1, 'triangle', 0.05); later(() => W.beep(990, 0.18, 'triangle', 0.05), 120); }
      if (result === 'win') W.toast(`Victory! ${ctx.stake ? W.delta(delta) + ' points' : ''} ${ratingDelta ? '· ' + W.delta(ratingDelta) + ' rating' : ''}`, 'success', 'trophy');
      if (isPB) W.Store.notify(`New personal best in <b>${g.name}</b>: ${score}`, 'star');
    }

    function resetLocal() {
      clearTimers(); if (mod) { mod.destroy(); mod = null; }
      escrowed = false; finished = false; roundScores = []; oppRounds = [];
    }

    return {
      title: g.name,
      html: `
        <a class="back" href="#/games">${icon('arrowLeft', 15)}All games</a>
        <div class="play-head" style="--c:${col}">
          <span class="ph-ic">${icon(g.icon, 26)}</span>
          <div><h1>${g.name}</h1><div class="ph-meta">${W.catPill(g.cat)}${W.diff(g.difficulty)}<span><span class="live-dot"></span> ${W.fmt(W.livePlayers(g))} playing</span><span>${icon('clock', 14)} ${g.duration}</span></div></div>
        </div>
        <div class="play-layout">
          <div class="stage" style="--c:${col}"><div class="stage-inner" data-stage></div></div>
          <div class="side-stack">${sideHtml()}</div>
        </div>`,
      mount(r) {
        root = r;
        stage = r.querySelector('[data-stage]');
        renderLobby();
        stage.addEventListener('click', (e) => {
          const t = e.target;
          const mb = t.closest('[data-mode]'); if (mb) { choice.mode = mb.dataset.mode; return renderLobby(); }
          const sb = t.closest('[data-stake]'); if (sb && !sb.disabled) { choice.stake = +sb.dataset.stake; return renderLobby(); }
          const db = t.closest('[data-d]'); if (db && !db.disabled) { choice.difficulty = +db.dataset.d; ctx.difficulty = choice.difficulty; return renderLobby(); }
          if (t.closest('[data-start]')) return start();
          if (t.closest('[data-again]')) { resetLocal(); ctx.mode = 'free'; choice.mode = 'practice'; return renderLobby(); }
          if (t.closest('[data-ranked]')) { resetLocal(); ctx.mode = 'free'; choice.mode = 'ranked'; return renderLobby(); }
          if (t.closest('[data-rematch]')) { resetLocal(); ctx.mode = 'ranked'; if (ctx.stake > S().user.balance) ctx.stake = 0; return renderLobby(); }
          if (t.closest('[data-newopp]')) { resetLocal(); ctx.mode = 'free'; choice.mode = 'ranked'; choice.stake = Math.min(ctx.stake, S().user.balance); return start(); }
        });
      },
      unmount() {
        clearTimers();
        if (mod) { mod.destroy(); mod = null; }
        if (escrowed && !finished) {
          if (ctx.mode === 'create') { W.Store.balance(ctx.stake, 'Refund: challenge not published'); W.toast('Challenge not published — entry refunded.', 'info'); }
          else {
            W.Store.record({ game: g.id, mode: ctx.mode, modeLabel: ctx.mode === 'ranked' ? 'Ranked' : 'Challenge', score: 0, oppName: ctx.opp && ctx.opp.name, oppHue: ctx.opp && ctx.opp.hue, result: 'forfeit', stake: ctx.stake, delta: -ctx.stake, ratingDelta: ctx.opp ? elo(S().user.rating, ctx.opp.rating, 0) : 0, stats: [] });
            if (ctx.mode === 'challenge') S().accepted[ctx.c.id] = { result: 'forfeit', ts: Date.now() };
            W.Store.save();
            W.toast(`Match forfeited — ${W.fmt(ctx.stake)} points lost.`, 'error');
          }
        }
      },
    };
  };

  function comingSoon(g) {
    return {
      title: g.name,
      html: `<a class="back" href="#/games">${icon('arrowLeft', 15)}All games</a>
        <div class="stage" style="--c:${W.CATS[g.cat].color}"><div class="stage-inner"><div class="stage-center"><div class="coming">
          <div class="art-frame">${W.art(g, { key: 'cs' })}</div>
          ${W.catPill(g.cat)}<h2 style="font-size:28px;margin:12px 0 6px">${g.name}</h2><p class="muted" style="margin-bottom:20px">${g.desc}</p>
          <span class="pill gold" style="margin-bottom:20px">${icon('rocket', 12)}In development</span>
          <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:18px"><button class="btn btn-primary" data-notify>${icon('bell', 16)}Notify me at launch</button><a class="btn btn-ghost" href="#/games">Browse playable games</a></div>
        </div></div></div></div>`,
      mount(root) {
        root.querySelector('[data-notify]').onclick = (e) => {
          e.currentTarget.disabled = true; e.currentTarget.innerHTML = icon('check', 16) + 'You’ll be notified';
          W.Store.notify(`We'll notify you when <b>${g.name}</b> launches.`, 'bell');
          W.toast(`You'll be notified when <b>${g.name}</b> launches.`, 'success');
        };
      },
    };
  }

  /* ======================= QUICK MATCH ======================= */
  P.quick = () => {
    const st = { game: 'random', stake: 100, diff: 2 };
    let timer = null;
    const render = (root) => {
      const u = S().user;
      root.querySelectorAll('.qm-game').forEach((b) => b.classList.toggle('on', b.dataset.g === st.game));
      const g = st.game === 'random' ? null : W.game(st.game);
      root.querySelector('[data-summary]').innerHTML = `
        <div style="display:flex;align-items:center;gap:12px">${W.avatar(u.name, 48, u.hue)}<div><b style="font-size:16px">${W.esc(u.name)}</b><div class="muted" style="font-size:12px">${W.fmt(u.rating)} rating · ${W.tierBadge(u.rating)}</div></div></div>
        <div class="field"><span class="label">Game</span><div class="card" style="padding:12px 14px;display:flex;align-items:center;gap:10px;background:var(--bg)">${g ? `<span class="ch-game-ic" style="--c:${W.CATS[g.cat].color};width:34px;height:34px;border-radius:10px">${icon(g.icon, 17)}</span><b>${g.name}</b>` : `<span class="ch-game-ic" style="--c:var(--lime);width:34px;height:34px;border-radius:10px">${icon('shuffle', 17)}</span><b>Random game</b>`}</div></div>
        <div class="field"><span class="label">Stake</span><div class="stake-row">${STAKES.map((s) => `<button data-stake="${s}" class="${st.stake === s ? 'on' : ''}" ${s > u.balance ? 'disabled' : ''}>${s ? '<span class="coin"></span>' + W.compact(s) : 'Friendly'}</button>`).join('')}</div></div>
        <div class="field"><span class="label">Difficulty</span><div class="seg">${[1, 2, 3].map((d) => `<button data-d="${d}" class="${st.diff === d ? 'on' : ''}">${W.diff(d)}</button>`).join('')}</div></div>
        <div class="kv"><span>Potential winnings</span><b class="gold">${st.stake ? W.pts(st.stake * 2) : 'Rating only'}</b></div>
        <div class="kv"><span>Estimated wait</span><b>~3 sec</b></div>
        <button class="btn btn-primary btn-lg btn-block" data-find>${icon('zap', 18)}Find match</button>
        <p class="hint" style="text-align:center">Virtual points only · no cash value</p>`;
    };
    const search = (root) => {
      const u = S().user;
      const g = st.game === 'random' ? W.pick(W.PLAYABLE) : W.game(st.game);
      if (st.stake > u.balance) return W.toast('Not enough points for that stake.', 'error');
      const opp = W.makeOpponent(u.rating);
      const box = root.querySelector('[data-summary]');
      const t0 = Date.now();
      box.innerHTML = `<div style="text-align:center"><span class="pill lime">${icon(g.icon, 12)}${g.name}</span></div><div class="radar"><div class="sweep"></div><span class="blip" style="left:26%;top:30%"></span><span class="blip" style="left:70%;top:62%;animation-delay:.6s"></span><span class="blip" style="left:58%;top:18%;animation-delay:1.1s"></span><div class="center">${W.avatar(u.name, 56, u.hue)}</div></div><div style="text-align:center"><h3 style="font-size:18px">Searching for opponent</h3><p class="muted mono" data-el>0:00</p><p class="muted" style="font-size:12px">${W.fmt(W.livePlayers(g))} players in queue · ±150 rating</p></div><button class="btn btn-ghost btn-block" data-cancel>Cancel</button>`;
      const el = box.querySelector('[data-el]');
      const iv = setInterval(() => { const s = Math.floor((Date.now() - t0) / 1000); el.textContent = `0:${String(s).padStart(2, '0')}`; }, 250);
      timer = setTimeout(() => {
        clearInterval(iv);
        W.beep(740, 0.1, 'triangle', 0.04);
        box.innerHTML = `<div style="text-align:center"><span class="pill lime">${icon('check', 12)}Match found</span></div><div class="vs-block" style="padding:18px 10px"><div class="vs-side">${W.avatar(u.name, 52, u.hue)}<b>${W.esc(u.name)}</b><small>${W.fmt(u.rating)}</small></div><div class="vs-mid">VS</div><div class="vs-side">${W.avatar(opp.name, 52, opp.hue)}<b>${W.esc(opp.name)}</b><small>${W.fmt(opp.rating)} · ${opp.country}</small></div></div><div class="kv"><span>Game</span><b>${g.name}</b></div><div class="kv"><span>Pot</span><b class="gold">${st.stake ? W.pts(st.stake * 2) : 'Friendly'}</b></div><p class="muted" style="text-align:center;font-size:13px">Entering match…</p>`;
        timer = setTimeout(() => {
          const qs = new URLSearchParams({ oppName: opp.name, oppRating: opp.rating, oppHue: opp.hue, oppCountry: opp.country, stake: st.stake, diff: st.diff });
          location.hash = `#/play/${g.id}?${qs}`;
        }, 1600);
      }, W.rand(1800, 3400));
      box.querySelector('[data-cancel]').onclick = () => { clearTimeout(timer); clearInterval(iv); render(root); };
      timer._iv = iv;
    };
    return {
      title: 'Quick Match',
      html: `
        <div class="page-head"><div><span class="eyebrow">${icon('zap', 14)}Instant matchmaking</span><h1 style="margin-top:8px">Quick match</h1><p>Pick a game and a stake. We'll pair you with an opponent of similar skill in seconds.</p></div></div>
        <div class="qm-layout">
          <div>
            <div class="qm-games">
              <button class="qm-game random" data-g="random"><div class="qg-art">${icon('shuffle', 46)}</div><div class="qg-body"><b>Random game</b><small>Surprise me</small></div></button>
              ${W.PLAYABLE.map((g) => `<button class="qm-game" data-g="${g.id}"><div class="qg-art">${W.art(g, { key: 'qm' })}</div><div class="qg-body"><b>${g.name}</b><small><span class="live-dot"></span>${W.fmt(W.livePlayers(g))} in queue</small></div></button>`).join('')}
            </div>
            <div class="card card-pad" style="margin-top:18px;display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:16px">
              <div style="display:flex;gap:12px"><span class="ch-game-ic" style="--c:var(--lime)">${icon('users', 20)}</span><div><b>Skill-based pairing</b><p class="muted" style="font-size:12px">Matched within ±150 rating points.</p></div></div>
              <div style="display:flex;gap:12px"><span class="ch-game-ic" style="--c:var(--gold)">${icon('shield', 20)}</span><div><b>Escrowed stakes</b><p class="muted" style="font-size:12px">Both stakes are held until the match ends.</p></div></div>
              <div style="display:flex;gap:12px"><span class="ch-game-ic" style="--c:#60A5FA">${icon('chart', 20)}</span><div><b>Rated matches</b><p class="muted" style="font-size:12px">Every result updates your skill rating.</p></div></div>
            </div>
          </div>
          <div class="card qm-summary" data-summary></div>
        </div>`,
      mount(root) {
        render(root);
        root.addEventListener('click', (e) => {
          const gb = e.target.closest('[data-g]'); if (gb) { st.game = gb.dataset.g; render(root); }
          const sb = e.target.closest('[data-stake]'); if (sb && !sb.disabled) { st.stake = +sb.dataset.stake; render(root); }
          const db = e.target.closest('[data-d]'); if (db) { st.diff = +db.dataset.d; render(root); }
          if (e.target.closest('[data-find]')) search(root);
        });
      },
      unmount() { if (timer) { clearTimeout(timer); if (timer._iv) clearInterval(timer._iv); } },
    };
  };

  /* ======================= CHALLENGES ======================= */
  W.acceptChallenge = (id) => {
    const c = W.normChallenge(W.SEED_CHALLENGES.find((x) => x.id === id));
    const g = W.game(c.game), f = W.FORMATS[c.format];
    const pot = c.format === 'lobby' ? c.stake * (c.entrants + 1) : c.stake * 2;
    const afford = W.Store.canAfford(c.stake);
    W.modal(`
      <div style="display:flex;gap:14px;align-items:center;margin-bottom:16px"><span class="ch-game-ic" style="--c:${W.CATS[g.cat].color};width:52px;height:52px;border-radius:14px">${icon(g.icon, 24)}</span><div><span class="pill">${icon(f.icon, 12)}${f.name}</span><h2 style="margin-top:6px">${W.esc(c.title)}</h2></div></div>
      <p class="m-sub">${W.esc(c.desc)}</p>
      <div class="card card-pad" style="background:var(--bg2)">
        <div class="kv"><span>Host</span><b style="display:flex;align-items:center;gap:8px">${W.avatar(c.creatorName, 22, c.creatorHue)}${W.esc(c.creatorName)} · ${W.fmt(c.creatorRating)}</b></div>
        <div class="kv"><span>Game</span><b>${g.name}</b></div>
        <div class="kv"><span>Difficulty</span><b>${W.diff(c.difficulty)}</b></div>
        <div class="kv"><span>Entry</span><b>${W.pts(c.stake)}</b></div>
        <div class="kv"><span>Pot</span><b class="gold">${W.pts(pot)}</b></div>
        <div class="kv"><span>Expires</span><b>${W.duration(c.expires - Date.now())}</b></div>
      </div>
      ${afford ? '' : '<p class="red" style="margin-top:12px;font-size:13px">You don’t have enough points for this entry.</p>'}
      <div class="m-actions"><button class="btn btn-ghost" data-close>Cancel</button><a class="btn btn-primary ${afford ? '' : 'disabled'}" ${afford ? `href="#/play/${c.game}?challenge=${c.id}"` : ''} data-close>${icon('swords', 16)}Accept & play</a></div>`);
  };

  P.challenges = (params, q) => {
    const st = { tab: q.tab || 'open', game: 'all', sort: 'new' };
    const draft = { game: 'reaction', title: '', desc: '', format: '1v1', difficulty: 2, stake: 250, hours: 24, visibility: 'public', target: 650 };
    const myCard = (c) => {
      const g = W.game(c.game), f = W.FORMATS[c.format];
      const open = c.status === 'open';
      const statusHtml = open ? '<span class="status-dot lime">Waiting for opponent</span>' : c.status === 'cancelled' ? '<span class="status-dot dim">Cancelled · refunded</span>' : c.status === 'expired' ? '<span class="status-dot dim">Expired · refunded</span>' : c.result === 'win' ? '<span class="status-dot lime">Won</span>' : c.result === 'draw' ? '<span class="status-dot muted">Draw · refunded</span>' : '<span class="status-dot red">Lost</span>';
      return `<article class="card ch-card">
        <div class="ch-top"><span class="ch-game-ic" style="--c:${W.CATS[g.cat].color}">${icon(g.icon, 20)}</span><div class="ch-meta"><b>${W.esc(c.title)}</b><small>${g.name} · ${W.DIFF[c.difficulty]} · ${c.visibility === 'private' ? 'Private' : 'Public'}</small></div><span class="pill">${icon(f.icon, 12)}${f.name}</span></div>
        <div class="ch-facts">
          <div class="ch-fact"><small>${c.format === 'target' ? 'Target' : 'Your score'}</small><b>${c.format === 'bo3' ? c.creatorRounds.join(' · ') : c.creatorRounds[0]}</b></div>
          <div class="ch-fact"><small>Entry</small><b>${W.pts(c.stake)}</b></div>
          <div class="ch-fact"><small>${open ? 'Expires' : 'Opponent'}</small><b>${open ? `<span data-countdown="${c.expires}">${W.duration(c.expires - Date.now())}</span>` : c.oppName ? W.esc(c.oppName) + (c.oppScore != null ? ' · ' + c.oppScore : '') : '—'}</b></div>
        </div>
        <div class="ch-foot">${statusHtml}${open ? `<div style="display:flex;gap:8px"><button class="btn btn-ghost btn-sm" data-share="${c.id}">${icon('link', 14)}Share</button><button class="btn btn-danger btn-sm" data-cancel="${c.id}">Cancel</button></div>` : c.delta ? W.delta(c.delta, ' pts') : ''}</div>
      </article>`;
    };
    const previewCard = () => {
      const g = W.game(draft.game);
      const fake = { id: 'preview', game: draft.game, title: draft.title || 'Your challenge title', desc: draft.desc || 'Describe your challenge so opponents know what they are getting into.', format: draft.format, difficulty: draft.difficulty, stake: draft.stake, entrants: 1, maxEntrants: draft.format === 'lobby' ? 8 : 2, expires: Date.now() + draft.hours * 36e5, creatorName: S().user.name, creatorHue: S().user.hue, creatorRating: S().user.rating };
      return W.challengeCard(fake).replace(/<button class="btn btn-primary btn-sm"[\s\S]*?<\/button>/, `<span class="pill lime">${icon('eye', 12)}Preview</span>`) + `<p class="hint" style="margin-top:10px">${g.name} · ${draft.format === 'target' ? 'Opponents must beat your target score of ' + draft.target + '.' : 'After creating, you’ll play to set the benchmark score.'}</p>`;
    };
    const renderTab = (root) => {
      const body = root.querySelector('[data-body]');
      const open = W.openChallenges();
      const mine = S().myChallenges;
      root.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === st.tab));
      root.querySelector('[data-c-open]').textContent = open.length;
      root.querySelector('[data-c-mine]').textContent = mine.length;
      if (st.tab === 'open') {
        let list = open.filter((c) => st.game === 'all' || c.game === st.game);
        list = list.sort(st.sort === 'stake' ? (a, b) => b.stake - a.stake : st.sort === 'ending' ? (a, b) => a.expires - b.expires : (a, b) => b.created - a.created);
        body.innerHTML = `
          <div class="lib-tools"><div class="chips"><button class="chip ${st.game === 'all' ? 'on' : ''}" data-gf="all">All games</button>${W.PLAYABLE.map((g) => `<button class="chip ${st.game === g.id ? 'on' : ''}" data-gf="${g.id}" style="--c:${W.CATS[g.cat].color}">${icon(g.icon, 14)}${g.name}</button>`).join('')}</div>
          <select class="select" data-sortc style="margin-left:auto"><option value="new">Newest</option><option value="stake">Highest entry</option><option value="ending">Ending soon</option></select></div>
          <div class="ch-grid">${list.length ? list.map(W.challengeCard).join('') : `<div class="empty" style="grid-column:1/-1">${icon('swords', 40)}<h3>No open challenges</h3><p>Be the first — create a challenge for others to accept.</p><button class="btn btn-primary" data-tab="create">${icon('plus', 16)}Create challenge</button></div>`}</div>`;
        body.querySelector('[data-sortc]').value = st.sort;
      } else if (st.tab === 'mine') {
        body.innerHTML = mine.length ? `<div class="ch-grid">${mine.map(myCard).join('')}</div>` : `<div class="card empty">${icon('swords', 40)}<h3>You haven't created any challenges</h3><p>Set the terms, post your score, and let others try to beat it.</p><button class="btn btn-primary" data-tab="create">${icon('plus', 16)}Create challenge</button></div>`;
      } else {
        body.innerHTML = `
          <div class="create-grid">
            <form class="card form-card" data-form novalidate>
              <div class="field"><span class="label">Game</span><div class="game-pick">${W.PLAYABLE.map((g) => `<button type="button" data-pg="${g.id}" class="${draft.game === g.id ? 'on' : ''}" style="--c:${W.CATS[g.cat].color}">${icon(g.icon, 22)}${g.name}</button>`).join('')}</div></div>
              <div class="field"><label for="ch-title">Challenge title</label><input id="ch-title" class="input" maxlength="48" placeholder="e.g. Sub-250 or bust" value="${W.esc(draft.title)}" data-in="title"><span class="hint"><span data-tc>${draft.title.length}</span>/48</span></div>
              <div class="field"><label for="ch-desc">Description</label><textarea id="ch-desc" class="textarea" maxlength="160" placeholder="Set the tone. What should challengers know?" data-in="desc">${W.esc(draft.desc)}</textarea></div>
              <div class="field"><span class="label">Competition format</span><div class="format-pick">${Object.entries(W.FORMATS).map(([k, f]) => `<button type="button" data-fm="${k}" class="${draft.format === k ? 'on' : ''}"><b>${icon(f.icon, 16)}${f.name}</b><small>${f.desc}</small></button>`).join('')}</div></div>
              ${draft.format === 'target' ? `<div class="field"><label for="ch-target">Target score (0–1000)</label><input id="ch-target" class="input" type="number" min="100" max="1000" value="${draft.target}" data-in="target"><span class="hint">Opponents who beat this score win the pot; otherwise you do.</span></div>` : ''}
              <div class="form-row">
                <div class="field"><span class="label">Difficulty</span><div class="seg">${[1, 2, 3].map((d) => `<button type="button" data-df="${d}" class="${draft.difficulty === d ? 'on' : ''}">${W.diff(d)}</button>`).join('')}</div></div>
                <div class="field"><label for="ch-hours">Expires after</label><select id="ch-hours" class="select" data-in="hours">${[[1, '1 hour'], [6, '6 hours'], [24, '24 hours'], [72, '3 days']].map(([v, l]) => `<option value="${v}" ${draft.hours === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
              </div>
              <div class="field"><span class="label">Entry (virtual points)</span><div class="stake-row">${[100, 250, 500, 1000, 2500].map((s) => `<button type="button" data-sk="${s}" class="${draft.stake === s ? 'on' : ''}" ${s > S().user.balance ? 'disabled' : ''}><span class="coin"></span>${W.compact(s)}</button>`).join('')}</div></div>
              <div class="field"><span class="label">Visibility</span><div class="seg"><button type="button" data-vis="public" class="${draft.visibility === 'public' ? 'on' : ''}">${icon('globe', 14)}Public marketplace</button><button type="button" data-vis="private" class="${draft.visibility === 'private' ? 'on' : ''}">${icon('lock', 14)}Private link</button></div></div>
              <div class="lobby-note">${icon('shield', 16)}<span>Your entry is held in escrow until the challenge is resolved. If nobody accepts before it expires, you're refunded in full. Virtual points only.</span></div>
              <button class="btn btn-primary btn-lg" type="submit">${icon(draft.format === 'target' ? 'check' : 'play', 16)}${draft.format === 'target' ? 'Publish challenge' : 'Create & set benchmark'}</button>
            </form>
            <div class="preview-card"><span class="label" style="display:block;margin-bottom:10px">Live preview</span><div data-preview>${previewCard()}</div></div>
          </div>`;
      }
    };
    const submit = (root) => {
      draft.title = draft.title.trim();
      if (draft.title.length < 3) { W.toast('Give your challenge a title (3+ characters).', 'error'); root.querySelector('#ch-title').focus(); return; }
      if (!W.Store.canAfford(draft.stake)) return W.toast('Not enough points for that entry.', 'error');
      if (draft.format === 'target') {
        const tgt = W.clamp(Math.round(+draft.target || 0), 100, 1000);
        W.Store.balance(-draft.stake, 'Escrow: ' + draft.title);
        S().myChallenges.unshift(Object.assign({}, draft, { id: 'u' + Date.now().toString(36), creator: 'me', creatorRounds: [tgt], status: 'open', created: Date.now(), resolveAt: Date.now() + W.rand(25000, 70000), expires: Date.now() + draft.hours * 36e5 }));
        W.Store.notify(`Your challenge <b>${W.esc(draft.title)}</b> is live.`, 'swords');
        W.toast('Challenge published!', 'success', 'swords');
        st.tab = 'mine'; renderTab(root);
        return;
      }
      W.setPending(Object.assign({}, draft));
      location.hash = `#/play/${draft.game}?create=1`;
    };
    return {
      title: 'Challenges',
      html: `
        <div class="page-head"><div><span class="eyebrow">${icon('swords', 14)}Player marketplace</span><h1 style="margin-top:8px">Challenges</h1><p>Accept open challenges from players worldwide, or create your own with custom rules and entry.</p></div>
          <button class="btn btn-primary" data-tab="create">${icon('plus', 16)}Create challenge</button></div>
        <div class="tabs"><button data-tab="open">${icon('globe', 15)}Open challenges <span class="count" data-c-open></span></button><button data-tab="mine">${icon('user', 15)}My challenges <span class="count" data-c-mine></span></button><button data-tab="create">${icon('plus', 15)}Create</button></div>
        <div data-body></div>`,
      mount(root) {
        renderTab(root);
        const updPreview = () => { const p = root.querySelector('[data-preview]'); if (p) p.innerHTML = previewCard(); };
        root.addEventListener('click', async (e) => {
          const t = e.target;
          const tb = t.closest('[data-tab]'); if (tb) { st.tab = tb.dataset.tab; renderTab(root); return; }
          const gf = t.closest('[data-gf]'); if (gf) { st.game = gf.dataset.gf; renderTab(root); return; }
          const pg = t.closest('[data-pg]'); if (pg) { draft.game = pg.dataset.pg; renderTab(root); return; }
          const fm = t.closest('[data-fm]'); if (fm) { draft.format = fm.dataset.fm; renderTab(root); return; }
          const df = t.closest('[data-df]'); if (df) { draft.difficulty = +df.dataset.df; renderTab(root); return; }
          const sk = t.closest('[data-sk]'); if (sk && !sk.disabled) { draft.stake = +sk.dataset.sk; renderTab(root); return; }
          const vis = t.closest('[data-vis]'); if (vis) { draft.visibility = vis.dataset.vis; renderTab(root); return; }
          const sh = t.closest('[data-share]'); if (sh) { const url = location.href.split('#')[0] + '#/challenges?c=' + sh.dataset.share; try { await navigator.clipboard.writeText(url); W.toast('Challenge link copied.', 'success', 'link'); } catch (err) { W.toast('Link: ' + W.esc(url), 'info', 'link'); } return; }
          const cn = t.closest('[data-cancel]');
          if (cn) {
            const c = S().myChallenges.find((x) => x.id === cn.dataset.cancel);
            if (!c || c.status !== 'open') return;
            const ok = await W.confirm('Cancel this challenge?', `“${W.esc(c.title)}” will be removed and your ${W.fmt(c.stake)} point entry refunded.`, 'Cancel challenge', true);
            if (!ok || c.status !== 'open') return;
            c.status = 'cancelled';
            W.Store.balance(c.stake, 'Refund: ' + c.title);
            W.toast('Challenge cancelled — entry refunded.', 'info');
            renderTab(root);
          }
        });
        root.addEventListener('input', (e) => {
          const k = e.target.dataset.in; if (!k) return;
          draft[k] = k === 'hours' || k === 'target' ? +e.target.value : e.target.value;
          if (k === 'title') root.querySelector('[data-tc]').textContent = e.target.value.length;
          updPreview();
        });
        root.addEventListener('change', (e) => {
          if (e.target.matches('[data-sortc]')) { st.sort = e.target.value; renderTab(root); }
          if (e.target.dataset.in === 'hours') { draft.hours = +e.target.value; updPreview(); }
        });
        root.addEventListener('submit', (e) => { e.preventDefault(); submit(root); });
        const offState = W.on('challenges', () => { if (st.tab !== 'create') renderTab(root); });
        this._off = offState;
      },
      unmount() { if (this._off) this._off(); },
    };
  };

  /* ---- Background resolver for the player's own challenges ---- */
  W.resolveChallenges = () => {
    const s = S();
    let changed = false;
    s.myChallenges.forEach((c) => {
      if (c.status !== 'open') return;
      if (Date.now() > c.expires) { c.status = 'expired'; W.Store.balance(c.stake, 'Refund: ' + c.title); changed = true; return; }
      if (Date.now() < c.resolveAt) return;
      const u = s.user, opp = W.makeOpponent(u.rating);
      let outcome, oppScore, pot = c.stake * 2;
      if (c.format === 'bo3') {
        const o = [0, 1, 2].map(() => W.skillScore(opp.rating));
        const w = c.creatorRounds.filter((x, i) => x > o[i]).length, l = c.creatorRounds.filter((x, i) => x < o[i]).length;
        outcome = w > l ? 1 : w < l ? 0 : 0.5; oppScore = Math.round(o.reduce((a, b) => a + b, 0) / 3);
      } else if (c.format === 'lobby') {
        const o = [0, 1, 2].map(() => W.skillScore(W.makeOpponent(u.rating).rating));
        oppScore = Math.max(...o); outcome = c.creatorRounds[0] > oppScore ? 1 : c.creatorRounds[0] < oppScore ? 0 : 0.5; pot = c.stake * 4;
      } else {
        oppScore = W.skillScore(opp.rating);
        outcome = c.creatorRounds[0] > oppScore ? 1 : c.creatorRounds[0] < oppScore ? 0 : 0.5;
      }
      const result = outcome === 1 ? 'win' : outcome === 0 ? 'loss' : 'draw';
      c.status = 'completed'; c.result = result; c.oppName = c.format === 'lobby' ? '3 entrants' : opp.name; c.oppScore = oppScore;
      c.delta = result === 'win' ? pot - c.stake : result === 'draw' ? 0 : -c.stake;
      if (result === 'win') W.Store.balance(pot, 'Won: ' + c.title);
      if (result === 'draw') W.Store.balance(c.stake, 'Refund (draw): ' + c.title);
      W.Store.record({ game: c.game, mode: 'challenge', modeLabel: W.FORMATS[c.format].name, score: c.creatorRounds[0], oppScore, oppName: c.oppName, oppHue: opp.hue, result, stake: c.stake, delta: c.delta, ratingDelta: 0, stats: [] });
      const msg = result === 'win' ? `<b>${W.esc(c.oppName)}</b> accepted “${W.esc(c.title)}” and lost — you won <b>${W.fmt(pot)}</b> points!` : result === 'loss' ? `<b>${W.esc(c.oppName)}</b> beat your challenge “${W.esc(c.title)}” (${oppScore} vs ${c.creatorRounds[0]}).` : `“${W.esc(c.title)}” ended in a draw. Entry refunded.`;
      W.Store.notify(msg, result === 'win' ? 'trophy' : 'swords');
      W.toast(msg, result === 'win' ? 'success' : 'info', result === 'win' ? 'trophy' : 'swords');
      changed = true;
    });
    if (changed) { W.Store.save(); W.emit('challenges'); }
  };
})(window.W);
