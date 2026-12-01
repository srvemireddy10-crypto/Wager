/* WAGER — practice runs, real-time PvP matches, matchmaking and the challenge marketplace.
   The browser only renders and relays inputs; results come from finish_attempt / get_match. */
(function (W) {
  const P = (W.Pages = W.Pages || {});
  const icon = W.icon;
  const me = () => W.Auth.profile;

  /* ---------- Runs one attempt: begin → play → finish. Resolves with the server result. ---------- */
  async function runAttempt(stage, matchId, g, hooks = {}) {
    const b = await W.rpc('begin_attempt', { p_match: matchId });
    const content = Object.assign({}, b.content);
    if (b.resumed) {
      const elapsed = new Date(b.server_now) - new Date(b.started_at);
      content.elapsed_ms = elapsed;
      W.toast('Resuming your attempt — the official clock kept running.', 'info', 'clock');
    }
    stage.innerHTML = `<div class="g-meta">${content.level ? `<span class="pill lvl" title="Content level 1–5, set from both players’ skill">${icon('trending', 12)}Level ${content.level}</span>` : ''}<span class="pill" data-gmode hidden></span><span class="g-fresh">${icon('sparkle', 12)}Fresh content this round</span></div><div data-game style="flex:1;display:flex;flex-direction:column"></div>`;
    const host = stage.querySelector('[data-game]');
    return new Promise((resolve, reject) => {
      let finished = false;
      const api = {
        action: (a, d) => W.rpc('attempt_action', { p_match: matchId, p_action: a, p_data: d }),
        progress: hooks.progress || (() => {}),
        mode: (text) => { const el = stage.querySelector('[data-gmode]'); if (el) { el.textContent = text || ''; el.hidden = !text; } },
      };
      const mod = W.GameModules[g.id](host, {
        content, api,
        onDone: async (payload) => {
          if (finished) return;
          finished = true;
          mod.destroy();
          hooks.setMod && hooks.setMod(null);
          stage.innerHTML = `<div class="stage-center"><div class="spinner"></div><h3 style="font-size:18px">Verifying your run…</h3><p class="muted">The server is checking your inputs and computing the score.</p></div>`;
          for (let i = 0; i < 3; i++) {
            try { return resolve(await W.rpc('finish_attempt', { p_match: matchId, p_payload: payload })); }
            catch (e) { if (i === 2 || /rate|closed|finished/i.test(W.errMsg(e))) return reject(e); await new Promise((r) => setTimeout(r, 800)); }
          }
        },
      });
      hooks.setMod && hooks.setMod(mod);
    });
  }

  const countdown = (stage, n, label) => new Promise((resolve) => {
    const tick = () => {
      if (!stage.isConnected) return resolve();
      if (n <= 0) return resolve();
      stage.innerHTML = `<div class="stage-center">${label ? `<span class="pill">${label}</span>` : ''}<div class="countdown">${n}</div><p class="muted">Get ready…</p></div>`;
      W.beep(n === 1 ? 660 : 520, 0.09, 'sine', 0.05);
      n--;
      setTimeout(tick, 800);
    };
    tick();
  });

  const statsGrid = (details) => details && details.stats ? `<div class="res-stats">${details.stats.map((s) => `<div class="res-stat"><small>${W.esc(s.label)}</small><b>${W.esc(s.value)}</b></div>`).join('')}</div>` : '';

  const sideHtml = (g) => `
    <div class="card side-card"><h4>${icon('info', 16)}How to play</h4><ul class="rules">${g.rules.map((r) => `<li>${r}</li>`).join('')}</ul></div>
    <div class="card side-card" data-mystats><h4>${icon('user', 16)}Your stats</h4>${W.skeleton(120)}</div>
    <div class="card side-card" data-topscores><h4>${icon('trophy', 16)}Top scores</h4>${W.skeleton(150)}</div>`;

  async function fillSide(root, g) {
    try {
      const [prof, lb] = await Promise.all([W.rpc('get_profile', { p_user: null }), W.rpc('get_leaderboard', { p_board: g.id, p_period: 'all', p_country: null })]);
      if (!W.alive(root)) return;
      const s = prof.stats.find((x) => x.game_id === g.id) || {};
      const box = root.querySelector('[data-mystats]');
      if (box) box.innerHTML = `<h4>${icon('user', 16)}Your stats</h4>
        <div class="kv"><span>Personal best</span><b class="${s.highest_score ? 'lime' : ''}">${s.highest_score || '—'}</b></div>
        <div class="kv"><span>Verified runs</span><b>${s.runs || 0}</b></div>
        <div class="kv"><span>PvP record</span><b>${s.games_played ? `${s.wins}W ${s.losses}L ${s.draws}D` : '—'}</b></div>
        <div class="kv"><span>Game rating</span><b>${s.rating || 1200}</b></div>
        <div class="kv"><span>Average score</span><b>${s.runs ? Math.round(s.average_score) : '—'}</b></div>`;
      const top = root.querySelector('[data-topscores]');
      const rows = lb.filter((r) => r.rank <= 5);
      if (top) top.innerHTML = `<h4>${icon('trophy', 16)}Top scores</h4>` + (rows.length ? rows.map((r) => `<div class="kv"><span style="display:flex;align-items:center;gap:8px;color:var(--text)"><span class="rank-n" style="width:16px">${r.rank}</span>${W.userAvatar(r, 24)}${W.esc(r.username)}</span><b class="mono">${r.value}</b></div>`).join('') : '<p class="dim" style="font-size:13px">No verified scores yet — set the first one.</p>');
    } catch (e) { /* side panel is optional */ }
  }

  /* ======================= PRACTICE PAGE (#/play/:game) ======================= */
  P.play = (params, q = {}) => {
    const g = W.game(params.id);
    if (!g) return P.notFound();
    const col = W.CATS[g.cat].color;
    if (!g.playable) return comingSoon(g);
    let mod = null, alive = true, difficulty = [1, 2, 3].includes(+q.d) ? +q.d : g.difficulty === 1 ? 1 : 2, stage, root;

    const lobby = () => {
      stage.innerHTML = `<div class="stage-center"><div class="lobby">
        <div class="lobby-title"><span class="pill cat" style="--c:${col}">${icon(g.icon, 12)}${g.cat}</span><h2>${g.name}</h2><p>${g.desc}</p></div>
        <div class="mode-cards">
          <button class="mode-card on" data-practice>${icon('refresh', 22)}<b>Practice</b><small>Risk-free solo run: no points, rating or win/loss record at stake. Personal bests still count.</small></button>
          <a class="mode-card" href="#/quick?game=${g.id}">${icon('swords', 22)}<b>Ranked match</b><small>Get matched with a real player. Same content for both. Rating on the line.</small></a>
        </div>
        <div class="field"><span class="label">Difficulty</span><div class="seg" data-diffseg>${[1, 2, 3].map((d) => `<button data-d="${d}" class="${difficulty === d ? 'on' : ''}">${W.diff(d)}</button>`).join('')}</div><small class="dim" style="display:block;margin-top:6px">Easy = levels 1–2 · Medium = 2–4 · Hard = 4–5. Within the band, the level follows your recent results.</small></div>
        <button class="btn btn-primary btn-lg btn-block" data-start>${icon('play', 16)}Start practice</button>
        <div class="lobby-note">${icon('shield', 16)}<span>Content is generated by the server and your score is computed there — refreshing or editing the page can’t change it.</span></div>
      </div></div>`;
    };

    async function start() {
      const btn = stage.querySelector('[data-start]'); if (btn) btn.disabled = true;
      let mid;
      try { mid = await W.rpc('start_practice', { p_game: g.id, p_difficulty: difficulty }); }
      catch (e) { W.toast(W.esc(W.errMsg(e)), 'error'); if (btn) btn.disabled = false; return; }
      await countdown(stage, 3);
      if (!alive) return;
      try {
        const r = await runAttempt(stage, mid, g, { setMod: (m) => (mod = m) });
        if (alive) result(r);
      } catch (e) {
        if (!alive) return;
        W.toast(W.esc(W.errMsg(e)), 'error');
        lobby();
      }
    }

    function result(r) {
      const pb = !r.details?.flag && r.score > (r.previous_best || 0) && r.previous_best > 0;
      stage.innerHTML = `<div class="stage-center"><div class="res">
        <div class="res-banner ${r.details?.flag ? 'loss' : 'neutral'}">${r.details?.flag ? 'RUN REJECTED' : 'RUN COMPLETE'}</div>
        <div class="res-sub">${W.esc(r.headline)}</div>
        ${pb ? `<span class="pb">${icon('star', 13)}New personal best</span>` : ''}
        <div class="res-score-lbl">Verified score</div>
        <div class="res-score" data-score>0</div>
        ${statsGrid(r.details)}
        <div class="res-actions"><button class="btn btn-primary" data-again>${icon('refresh', 16)}Play again</button><a class="btn btn-ghost" href="#/quick?game=${g.id}">${icon('swords', 16)}Play ranked</a><a class="btn btn-ghost" href="#/leaderboards">${icon('chart', 16)}Leaderboards</a></div>
      </div></div>`;
      W.countUp(stage.querySelector('[data-score]'), r.score);
      if (pb) W.toast(`New personal best in <b>${g.name}</b>: ${r.score}`, 'gold', 'star');
      fillSide(root, g);
      W.Auth.refresh();
    }

    return {
      title: g.name,
      html: `
        <a class="back" href="#/practice">${icon('arrowLeft', 15)}Practice</a>
        <div class="play-head" style="--c:${col}">
          <span class="ph-ic">${icon(g.icon, 26)}</span>
          <div><h1>${g.name}</h1><div class="ph-meta">${W.catPill(g.cat)}${W.diff(g.difficulty)}<span>${icon('clock', 14)} ${g.duration}</span><span>${icon('shield', 14)} Server-verified</span><span class="pill lime">${icon('target', 12)}Practice · no risk</span></div></div>
        </div>
        <div class="play-layout">
          <div class="stage" style="--c:${col}"><div class="stage-inner" data-stage></div></div>
          <div class="side-stack">${sideHtml(g)}</div>
        </div>`,
      mount(r) {
        root = r; stage = r.querySelector('[data-stage]');
        lobby();
        fillSide(root, g);
        if (q.go === '1') { history.replaceState(null, '', `#/play/${g.id}?d=${difficulty}`); start(); }
        stage.addEventListener('click', (e) => {
          const db = e.target.closest('[data-d]'); if (db) { difficulty = +db.dataset.d; return lobby(); }
          if (e.target.closest('[data-start]')) return start();
          if (e.target.closest('[data-again]')) return lobby();
        });
      },
      unmount() { alive = false; if (mod) mod.destroy(); },
    };
  };

  function comingSoon(g) {
    return {
      title: g.name,
      html: `<a class="back" href="#/games">${icon('arrowLeft', 15)}All games</a>
        <div class="stage" style="--c:${W.CATS[g.cat].color}"><div class="stage-inner"><div class="stage-center"><div class="coming">
          <div class="art-frame">${W.art(g, { key: 'cs' })}</div>
          ${W.catPill(g.cat)}<h2 style="font-size:28px;margin:12px 0 6px">${g.name}</h2><p class="muted" style="margin-bottom:20px">${g.desc}</p>
          <span class="pill gold">${icon('rocket', 12)}In development</span>
          <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:18px"><a class="btn btn-primary" href="#/games">Browse playable games</a></div>
        </div></div></div></div>`,
    };
  }

  /* ======================= MATCH PAGE (#/match/:id) ======================= */
  P.match = (params) => {
    const id = params.id;
    let m = null, root, stage, chan = null, mod = null, alive = true, poll = null, playing = false, offset = 0;
    const timers = [];
    const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };

    const oppChip = (s) => {
      const el = root && root.querySelector('[data-oppstatus]');
      if (!el || !m || !m.opponent) return;
      const o = m.opponent;
      let txt, cls;
      if (m.status !== 'active') { txt = 'Match over'; cls = 'muted'; }
      else if (s && s.opponentState && s.opponentState.phase === 'finished' || o.finished) { txt = 'Finished'; cls = 'lime'; }
      else if (s && s.opponentOnline) { txt = s.opponentState && s.opponentState.label ? 'Playing · ' + s.opponentState.label : 'Connected'; cls = 'lime'; }
      else if (m.mode === 'challenge') { txt = o.started ? 'Played earlier / offline' : 'Hasn’t played yet'; cls = 'muted'; }
      else { txt = 'Disconnected'; cls = 'red'; }
      el.innerHTML = `<span class="status-dot ${cls}">${W.esc(txt)}</span>`;
    };

    const header = () => {
      const g = W.game(m.game_id), u = m.me, o = m.opponent;
      return `
        <a class="back" href="${m.mode === 'challenge' ? '#/challenges?tab=mine' : '#/quick'}">${icon('arrowLeft', 15)}${m.mode === 'challenge' ? 'My challenges' : 'Quick match'}</a>
        <div class="play-head" style="--c:${W.CATS[g.cat].color}">
          <span class="ph-ic">${icon(g.icon, 26)}</span>
          <div><h1>${m.challenge ? W.esc(m.challenge.title) : g.name}</h1><div class="ph-meta">${W.catPill(g.cat)}<span class="pill">${m.mode === 'ranked' ? 'Ranked' : 'Challenge'}</span>${W.diff(m.difficulty)}${m.challenge && m.challenge.stake ? `<span>Pot ${W.pts(m.challenge.stake * 2)}</span>` : ''}${m.status === 'active' ? `<span>${icon('clock', 14)} Deadline <span data-countdown="${new Date(m.ends_at).getTime()}">${W.duration(new Date(m.ends_at) - Date.now())}</span></span>` : ''}</div></div>
        </div>
        <div class="vs-block match-vs">
          <div class="vs-side">${W.userAvatar(u, 56)}<b>${W.esc(u.username)}</b><small>${W.fmt(u.rating)} · ${W.tier(u.rating).name}</small></div>
          <div class="vs-mid">VS<small>${g.name}</small></div>
          <div class="vs-side">${W.userAvatar(o, 56)}<a href="#/u/${o.id}"><b>${W.esc(o.username)}</b></a><small>${W.fmt(o.rating)} · ${W.tier(o.rating).name}</small><div data-oppstatus></div></div>
        </div>`;
    };

    async function load() {
      const t0 = Date.now();
      m = await W.rpc('get_match', { p_match: id });
      offset = new Date(m.server_now).getTime() - (t0 + Date.now()) / 2;
      return m;
    }
    const serverNow = () => Date.now() + offset;

    function render() {
      root.innerHTML = header() + `<div class="stage match-stage" style="--c:${W.CATS[W.game(m.game_id).cat].color}"><div class="stage-inner" data-stage></div></div>`;
      stage = root.querySelector('[data-stage]');
      oppChip();
      if (m.status !== 'active') return showResult();
      if (m.me.finished) return waiting();
      if (m.mode === 'ranked') return rankedStart();
      challengeLobby();
    }

    function ensureChannel() {
      if (chan || !m || m.status !== 'active') return;
      chan = W.matchChannel(id, m.me, (s, ev) => {
        oppChip(s);
        if (ev === 'finished' && !playing) refresh();
      });
      chan.track({ phase: m.me.finished ? 'finished' : 'lobby' });
    }

    function rankedStart() {
      const ms = new Date(m.start_at).getTime() - serverNow();
      if (ms > 1000) {
        const secs = Math.ceil(ms / 1000);
        stage.innerHTML = `<div class="stage-center"><span class="pill lime">${icon('check', 12)}Opponent found</span><div class="countdown" data-cd>${secs}</div><p class="muted">Both players start at the same moment with identical content.</p></div>`;
        const iv = setInterval(() => {
          const left = new Date(m.start_at).getTime() - serverNow();
          const el = stage.querySelector('[data-cd]');
          if (!alive || !el) return clearInterval(iv);
          if (left <= 0) { clearInterval(iv); play(); return; }
          const n = Math.ceil(left / 1000);
          if (el.textContent !== String(n)) { el.textContent = n; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; W.beep(n === 1 ? 660 : 520, 0.09, 'sine', 0.05); }
        }, 100);
        timers.push(iv);
      } else play();
    }

    function challengeLobby() {
      const g = W.game(m.game_id);
      stage.innerHTML = `<div class="stage-center"><div class="lobby">
        <div class="lobby-title"><span class="pill">${icon('swords', 12)}Asynchronous challenge</span><h2>${m.me.started ? 'Resume your attempt' : 'Your turn'}</h2>
          <p>${m.opponent.finished ? 'Your opponent has already played. Their score stays hidden until you finish.' : 'Play whenever you’re ready before the deadline. Both of you get identical content.'}</p></div>
        ${m.challenge && m.challenge.description ? `<div class="lobby-note">${icon('info', 16)}<span>${W.esc(m.challenge.description)}</span></div>` : ''}
        <div class="card card-pad"><div class="kv"><span>Game</span><b>${g.name}</b></div><div class="kv"><span>Difficulty</span><b>${W.DIFF[m.difficulty]}</b></div><div class="kv"><span>Pot</span><b>${m.challenge && m.challenge.stake ? W.pts(m.challenge.stake * 2) : 'Rating only'}</b></div></div>
        <button class="btn btn-primary btn-lg btn-block" data-go>${icon('play', 16)}${m.me.started ? 'Resume' : 'Start my attempt'}</button>
        <div class="lobby-note">${icon('shield', 16)}<span>Once you start, the server clock runs. Leaving mid-game doesn’t pause it.</span></div>
      </div></div>`;
      stage.querySelector('[data-go]').onclick = async () => { await countdown(stage, 3); if (alive) play(); };
    }

    async function play() {
      if (!alive) return;
      playing = true;
      const g = W.game(m.game_id);
      chan && chan.track({ phase: 'playing', label: 'Starting' });
      let lastSent = 0;
      try {
        const r = await runAttempt(stage, id, g, {
          setMod: (x) => (mod = x),
          progress: (p) => { if (Date.now() - lastSent > 700) { lastSent = Date.now(); chan && chan.track(Object.assign({}, p)); chan && chan.send('progress', p); } },
        });
        playing = false;
        if (!alive) return;
        chan && chan.track({ phase: 'finished' });
        chan && chan.send('finished', {});
        if (r.details && r.details.flag) W.toast('Your run was rejected by server validation: ' + W.esc(r.details.flag), 'error');
        await refresh();
      } catch (e) {
        playing = false;
        if (!alive) return;
        W.toast(W.esc(W.errMsg(e)), 'error');
        await refresh();
      }
    }

    function waiting() {
      const u = m.me;
      stage.innerHTML = `<div class="stage-center" data-waiting><div class="res">
        <span class="pill lime">${icon('check', 12)}Your run is verified</span>
        <div class="res-score-lbl">Your score</div>
        <div class="res-score">${u.score ?? '—'}</div>
        ${statsGrid(u.details)}
        <div class="spinner"></div>
        <h3 style="font-size:18px">Waiting for ${W.esc(m.opponent.username)}…</h3>
        <p class="muted">${m.mode === 'ranked' ? 'Results appear the instant they finish. If they never start, or run past the game’s time limit, you win by forfeit automatically.' : 'They have until the deadline to play. You’ll get a notification with the result.'}</p>
        <div class="res-actions"><a class="btn btn-ghost" href="#/">${icon('home', 16)}Home</a><a class="btn btn-ghost" href="#/challenges">${icon('swords', 16)}Challenges</a></div>
      </div></div>`;
      clearInterval(poll);
      poll = setInterval(refresh, m.mode === 'ranked' ? 2500 : 10000);
    }

    let lastClaim = 0;
    async function refresh() {
      if (!alive) return;
      try { await load(); } catch (e) { return; }
      if (!alive) return;
      // Finished and waiting: ask the server whether the opponent has forfeited (no-show / past time limit).
      if (m.status === 'active' && m.me.finished && m.opponent && !m.opponent.finished && Date.now() - lastClaim > 6000) {
        lastClaim = Date.now();
        try { const c = await W.rpc('claim_forfeit', { p_match: id }); if (c.status === 'completed') await load(); } catch (e) { /* server decides; retry later */ }
        if (!alive) return;
      }
      if (m.status !== 'active') { clearInterval(poll); render(); W.Auth.refresh(); return; }
      if (m.me.finished && !stage.querySelector('[data-waiting]')) render();
      oppChip();
    }

    function showResult() {
      const r = m.result, u = m.me, o = m.opponent;
      if (chan) { chan.close(); chan = null; }
      if (!r) {
        stage.innerHTML = `<div class="stage-center"><div class="res"><div class="res-banner neutral">NO RESULT</div><div class="res-sub">Neither player finished before the deadline. Any entry points were refunded.</div><div class="res-actions"><a class="btn btn-primary" href="#/quick?game=${m.game_id}">Play again</a></div></div></div>`;
        return;
      }
      const res = r.winner === null ? 'draw' : r.winner === u.id ? 'win' : 'loss';
      const banner = { win: 'VICTORY', loss: 'DEFEAT', draw: 'DRAW' }[res];
      const max = Math.max(r.my_score || 0, r.opp_score || 0, 1);
      const stake = m.challenge && m.challenge.stake;
      stage.innerHTML = `<div class="stage-center"><div class="res">
        <div class="res-banner ${res}">${banner}</div>
        <div class="res-sub">${r.reason === 'forfeit' ? (r.my_score == null ? 'You didn’t finish in time — the match was awarded by forfeit.' : `${W.esc(o.username)} didn’t finish in time — you win by forfeit.`) : 'Verified by the server'}</div>
        <div class="res-score-lbl">Your score</div>
        <div class="res-score" data-score>0</div>
        <div class="cmp">
          <div class="cmp-row"><span class="who">${W.userAvatar(u, 24)}<span>You</span></span><div class="bar"><i data-w="${((r.my_score || 0) / max) * 100}"></i></div><b>${r.my_score ?? '—'}</b></div>
          <div class="cmp-row opp"><span class="who">${W.userAvatar(o, 24)}<span>${W.esc(o.username)}</span></span><div class="bar"><i data-w="${((r.opp_score || 0) / max) * 100}"></i></div><b>${r.opp_score ?? '—'}</b></div>
        </div>
        ${statsGrid(u.details)}
        <div class="res-rewards">
          ${r.my_delta != null ? `<span class="reward">${icon('chart', 16)}${W.delta(r.my_delta)}<small>rating</small></span>` : ''}
          ${stake ? `<span class="reward"><span class="coin"></span>${W.delta(res === 'win' ? stake : res === 'loss' ? -stake : 0)}<small>points</small></span>` : ''}
        </div>
        <div class="res-actions">
          ${m.mode === 'ranked' ? `<a class="btn btn-primary" href="#/quick?game=${m.game_id}&auto=1">${icon('refresh', 16)}Play again</a>` : `<a class="btn btn-primary" href="#/challenges">${icon('swords', 16)}More challenges</a>`}
          <a class="btn btn-ghost" href="#/history">${icon('history', 16)}Match history</a>
          <a class="btn btn-ghost" href="#/leaderboards">${icon('chart', 16)}Leaderboards</a>
        </div>
      </div></div>`;
      W.countUp(stage.querySelector('[data-score]'), r.my_score || 0);
      setTimeout(() => stage.querySelectorAll('.cmp-row .bar i').forEach((b) => (b.style.width = b.dataset.w + '%')), 80);
      if (res === 'win' && Date.now() - new Date(m.ended_at).getTime() < 60000) {
        W.confetti(root.querySelector('.stage'));
        W.beep(660, 0.1, 'triangle', 0.05); setTimeout(() => W.beep(990, 0.18, 'triangle', 0.05), 120);
      }
    }

    return {
      title: 'Match',
      html: `<div data-match>${W.skeleton(140)}<div style="height:18px"></div>${W.skeleton(480)}</div>`,
      async mount(r) {
        root = r;
        try { await load(); } catch (e) { root.innerHTML = W.emptyState('swords', 'Match unavailable', W.esc(W.errMsg(e)), '<a class="btn btn-primary" href="#/quick">Find a match</a>'); return; }
        if (!alive) return;
        render();
        ensureChannel();
      },
      unmount() {
        alive = false;
        timers.forEach((t) => { clearTimeout(t); clearInterval(t); });
        clearInterval(poll);
        if (mod) mod.destroy();
        if (chan) chan.close();
        if (playing) W.toast('You left mid-match. Your run continues on the server clock — return before the deadline or it counts as unfinished.', 'error', 'clock');
      },
    };
  };

  /* ======================= QUICK MATCH (#/quick) ======================= */
  P.quick = (params, q) => {
    const st = { game: W.game(q.game) && W.game(q.game).playable ? q.game : 'reaction', searching: false };
    let poll = null, clock = null, countsTimer = null, push = null, t0 = 0, root, alive = true, counts = { queues: {} }, lastStatus = 0;
    const qn = (id) => (counts.queues && counts.queues[id]) || 0;
    const paintCounts = () => {
      if (!root) return;
      root.querySelectorAll('[data-qc]').forEach((el) => {
        const n = qn(el.dataset.qc);
        el.innerHTML = n ? `<span class="live-dot"></span>${n} searching` : '';
      });
      const on = root.querySelector('[data-online]');
      if (on && counts.online != null) on.textContent = `${W.fmt(counts.online)} online · ${W.fmt(counts.in_matches || 0)} live matches`;
    };
    const loadCounts = async () => { try { counts = await W.rpc('queue_counts'); paintCounts(); } catch (e) { /* optional */ } };
    const render = () => {
      root.querySelectorAll('.qm-game').forEach((b) => b.classList.toggle('on', b.dataset.g === st.game));
      const g = W.game(st.game), u = me();
      const box = root.querySelector('[data-summary]');
      if (st.searching) {
        box.innerHTML = `<div style="text-align:center"><span class="pill lime">${icon(g.icon, 12)}${g.name} queue</span></div>
          <div class="radar"><div class="sweep"></div><span class="blip" style="left:26%;top:30%"></span><span class="blip" style="left:70%;top:62%;animation-delay:.6s"></span><div class="center">${W.userAvatar(u, 56)}</div></div>
          <div style="text-align:center" aria-live="polite"><h3 style="font-size:18px">Searching for a real opponent</h3><p class="muted mono" data-el>0:00</p><p class="muted" style="font-size:12px" data-qs>Joining the ${g.name} queue…</p></div>
          <div class="qm-lowpop" data-lowpop hidden>${icon('info', 16)}<span>Nobody else is searching for <b>${g.name}</b> right now. You’ll stay in the queue and be matched the moment someone joins — keep this tab open. Or <a class="link" href="#/challenges?tab=create&game=${g.id}">post a challenge</a> that others can accept later.</span></div>
          <button class="btn btn-ghost btn-block" data-cancel>${icon('x', 16)}Cancel search</button>`;
        return;
      }
      box.innerHTML = `
        <div style="display:flex;align-items:center;gap:12px">${W.userAvatar(u, 48)}<div><b style="font-size:16px">${W.esc(u.username)}</b><div class="muted" style="font-size:12px">${W.fmt(u.rating)} rating · ${W.tierBadge(u.rating)}</div></div></div>
        <div class="field"><span class="label">Game</span><div class="card" style="padding:12px 14px;display:flex;align-items:center;gap:10px;background:var(--bg)"><span class="ch-game-ic" style="--c:${W.CATS[g.cat].color};width:34px;height:34px;border-radius:10px">${icon(g.icon, 17)}</span><b>${g.name}</b><span class="qc" data-qc="${g.id}" style="margin-left:auto"></span></div></div>
        <div class="kv"><span>Format</span><b>1v1 · identical content · same start</b></div>
        <div class="kv"><span>Difficulty</span><b>Set from both players’ skill</b></div>
        <div class="kv"><span>At stake</span><b>Overall + ${g.name} rating</b></div>
        <div class="kv"><span>Pairing</span><b>Closest rating in this game’s queue</b></div>
        <button class="btn btn-primary btn-lg btn-block" data-find>${icon('zap', 18)}Find match</button>
        <p class="hint" style="text-align:center;margin-top:8px" data-online></p>`;
      paintCounts();
    };
    function stopSearch() {
      st.searching = false;
      clearInterval(poll); clearInterval(clock); poll = clock = null;
      if (push) { push.close(); push = null; }
    }
    async function status() {
      if (!alive || !st.searching) return;
      lastStatus = Date.now();
      try {
        const qs = await W.rpc('queue_status');
        if (!alive || !st.searching) return;
        if (qs.status === 'matched') return go(qs.match_id);
        if (qs.status === 'idle') { stopSearch(); render(); W.toast('You were removed from the queue (connection lost or tab inactive). Search again to rejoin.', 'info'); return; }
        const others = Math.max(0, (qs.queue_size || 1) - 1);
        const el2 = root.querySelector('[data-qs]');
        if (el2) el2.textContent = others ? `${others} other player${others === 1 ? '' : 's'} searching for ${W.gameName(qs.game_id)}` : `You’re the only one searching for ${W.gameName(qs.game_id)} right now`;
        const lp = root.querySelector('[data-lowpop]'); if (lp) lp.hidden = !(others === 0 && Date.now() - t0 > 15000);
      } catch (e) {
        const el2 = root.querySelector('[data-qs]'); if (el2) el2.textContent = 'Connection hiccup — still searching…';
      }
    }
    async function find() {
      if (st.searching) return;
      const btn = root.querySelector('[data-find]'); if (btn) { btn.disabled = true; btn.innerHTML = `<span class="spinner sm"></span>Joining queue…`; }
      let r;
      try { r = await W.rpc('join_queue', { p_game: st.game }); }
      catch (e) { W.toast(W.esc(W.errMsg(e)), 'error'); render(); return; }
      if (!alive) { W.rpc('leave_queue').catch(() => {}); return; }
      if (r.status === 'matched') return go(r.match_id);
      st.searching = true; t0 = Date.now(); render();
      const panel = root.querySelector('[data-summary]');
      if (panel && panel.getBoundingClientRect().top > window.innerHeight * 0.6) panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
      // Instant: the server pushes the match id to this private topic when someone pairs with us.
      push = W.listen(r.topic, 'matched', (p) => { if (st.searching && p.match_id) go(p.match_id); });
      // Fallback + heartbeat (the server drops entries silent for 20 s).
      poll = setInterval(status, 3000);
      clock = setInterval(() => {
        const el = root.querySelector('[data-el]'); const s = Math.floor((Date.now() - t0) / 1000);
        if (el) el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
        if (Date.now() - lastStatus > 3500) status();   // catch up after the tab was throttled
      }, 1000);
      status();
    }
    function go(matchId) {
      stopSearch();
      W.beep(740, 0.1, 'triangle', 0.04);
      location.hash = '#/match/' + matchId;
    }
    async function cancel() {
      stopSearch();
      render();
      try { await W.rpc('leave_queue'); W.toast('Search cancelled.', 'info'); } catch (e) { /* ignore */ }
    }
    return {
      title: 'Quick Match',
      html: `
        <div class="page-head"><div><span class="eyebrow">${icon('zap', 14)}Real-time matchmaking</span><h1 style="margin-top:8px">Quick match</h1><p>Pick a game and get paired with another real player. Both of you play the same server-generated content at the same moment.</p></div></div>
        <div class="qm-layout">
          <div>
            <div class="qm-games">${W.PLAYABLE.map((g) => `<button class="qm-game" data-g="${g.id}"><div class="qg-art">${W.art(g, { key: 'qm' })}</div><div class="qg-body"><b>${g.name}</b><small>${g.cat} · ${g.duration}</small><span class="qc" data-qc="${g.id}"></span></div></button>`).join('')}</div>
            <div class="card card-pad" style="margin-top:18px;display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:16px">
              <div style="display:flex;gap:12px"><span class="ch-game-ic" style="--c:var(--lime)">${icon('users', 20)}</span><div><b>Real players only</b><p class="muted" style="font-size:12px">No bots. You’re paired with the closest rating in the queue.</p></div></div>
              <div style="display:flex;gap:12px"><span class="ch-game-ic" style="--c:var(--gold)">${icon('shield', 20)}</span><div><b>Server-verified</b><p class="muted" style="font-size:12px">Identical content, server-side scoring, results applied once.</p></div></div>
              <div style="display:flex;gap:12px"><span class="ch-game-ic" style="--c:#60A5FA">${icon('clock', 20)}</span><div><b>Fair deadlines</b><p class="muted" style="font-size:12px">If your opponent disconnects and doesn’t finish, you win by forfeit.</p></div></div>
            </div>
          </div>
          <div class="card qm-summary" data-summary></div>
        </div>`,
      mount(r) {
        root = r;
        render();
        root.addEventListener('click', (e) => {
          const gb = e.target.closest('[data-g]'); if (gb && !st.searching) { st.game = gb.dataset.g; render(); }
          if (e.target.closest('[data-find]')) find();
          if (e.target.closest('[data-cancel]')) cancel();
        });
        loadCounts();
        countsTimer = setInterval(loadCounts, 10000);
        if (q.auto) find();
      },
      unmount() { alive = false; const was = st.searching; stopSearch(); clearInterval(countsTimer); if (was) W.rpc('leave_queue').catch(() => {}); },
    };
  };

  /* ======================= CHALLENGES ======================= */
  W.acceptChallenge = async (id) => {
    if (!W.Auth.signedIn) return W.Auth.signIn();
    let c;
    try { c = await W.rpc('get_challenge', { p_challenge: id }); } catch (e) { return W.toast(W.esc(W.errMsg(e)), 'error'); }
    const g = W.game(c.game_id);
    const afford = (me().points || 0) >= c.stake;
    const open = c.status === 'open' && new Date(c.expires_at) > new Date();
    W.modal(`
      <div style="display:flex;gap:14px;align-items:center;margin-bottom:16px"><span class="ch-game-ic" style="--c:${W.CATS[g.cat].color};width:52px;height:52px;border-radius:14px">${icon(g.icon, 24)}</span><div><span class="pill">${icon('swords', 12)}Head-to-head</span><h2 style="margin-top:6px">${W.esc(c.title)}</h2></div></div>
      <p class="m-sub">${W.esc(c.description || 'No description.')}</p>
      <div class="card card-pad" style="background:var(--bg2)">
        <div class="kv"><span>Host</span><b style="display:flex;align-items:center;gap:8px">${W.userAvatar(c.creator, 22)}${W.esc(c.creator.username)} · ${W.fmt(c.creator.rating)}</b></div>
        <div class="kv"><span>Game</span><b>${g.name}</b></div>
        <div class="kv"><span>Difficulty</span><b>${W.diff(c.difficulty)}</b></div>
        <div class="kv"><span>Entry</span><b>${c.stake ? W.pts(c.stake) : 'Free'}</b></div>
        <div class="kv"><span>Pot</span><b class="gold">${c.stake ? W.pts(c.stake * 2) : 'Rating only'}</b></div>
        <div class="kv"><span>After accepting</span><b>Both players have 24h to play</b></div>
      </div>
      ${!open ? '<p class="red" style="margin-top:12px;font-size:13px">This challenge is no longer open.</p>' : c.is_mine ? '<p class="muted" style="margin-top:12px;font-size:13px">This is your challenge.</p>' : !afford ? '<p class="red" style="margin-top:12px;font-size:13px">You don’t have enough points for this entry.</p>' : ''}
      <div class="m-actions"><button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" data-go ${!open || c.is_mine || !afford ? 'disabled' : ''}>${icon('swords', 16)}Accept & play</button></div>`, {
      onMount(mEl, close) {
        mEl.querySelector('[data-go]').onclick = async (e) => {
          e.currentTarget.disabled = true;
          try {
            const mid = await W.rpc('accept_challenge', { p_challenge: id });
            close(); W.Auth.refresh();
            location.hash = '#/match/' + mid;
          } catch (err) { W.toast(W.esc(W.errMsg(err)), 'error'); close(); W.emit('challenges'); }
        };
      },
    });
  };

  P.challenge = (params) => ({
    title: 'Challenge',
    html: `<div data-one>${W.skeleton(260)}</div>`,
    async mount(root) {
      try {
        const c = await W.rpc('get_challenge', { p_challenge: params.id });
        if (!W.alive(root)) return;
        root.innerHTML = `<a class="back" href="#/challenges">${icon('arrowLeft', 15)}All challenges</a><div style="max-width:520px">${W.challengeCard(c)}</div>
          ${c.match_id && (c.is_mine || (c.opponent && c.opponent.id === me().id)) ? `<p style="margin-top:14px"><a class="btn btn-primary" href="#/match/${c.match_id}">Open match</a></p>` : ''}`;
      } catch (e) { root.innerHTML = W.emptyState('swords', 'Challenge unavailable', W.esc(W.errMsg(e))); }
    },
  });

  P.challenges = (params, q) => {
    const st = { tab: q.tab || 'open', game: '' };
    const draft = { game: W.game(q.game) && W.game(q.game).playable ? q.game : 'reaction', title: '', desc: '', difficulty: 2, stake: 250, hours: 24, visibility: 'public' };
    let root, off;

    const myCard = (c) => {
      const g = W.game(c.game_id);
      const uid = me().id;
      const iAmCreator = c.creator.id === uid;
      const other = iAmCreator ? c.opponent : c.creator;
      const mm = c.match;
      let status, action = '';
      if (c.status === 'open') { status = '<span class="status-dot lime">Waiting for an opponent</span>'; action = `<div style="display:flex;gap:8px">${c.visibility === 'private' ? `<button class="btn btn-ghost btn-sm" data-share="${c.id}">${icon('link', 14)}Share</button>` : ''}<button class="btn btn-danger btn-sm" data-cancel="${c.id}">Cancel</button></div>`; }
      else if (c.status === 'matched' && mm && mm.status === 'active') {
        status = mm.my_finished ? '<span class="status-dot gold">Waiting for opponent’s turn</span>' : '<span class="status-dot lime">Your turn</span>';
        action = `<a class="btn ${mm.my_finished ? 'btn-ghost' : 'btn-primary'} btn-sm" href="#/match/${c.match_id}">${mm.my_finished ? 'View' : icon('play', 12) + 'Play'}</a>`;
      } else if (c.status === 'completed' && mm) {
        const res = mm.status === 'abandoned' ? 'none' : mm.winner === null ? 'draw' : mm.winner === uid ? 'win' : 'loss';
        status = { win: '<span class="status-dot lime">Won</span>', loss: '<span class="status-dot red">Lost</span>', draw: '<span class="status-dot muted">Draw · refunded</span>', none: '<span class="status-dot muted">No result · refunded</span>' }[res];
        action = `<span class="mono">${mm.my_score ?? '—'} <span class="dim">vs</span> ${mm.opp_score ?? '—'}</span> <a class="btn btn-ghost btn-sm" href="#/match/${c.match_id}">View</a>`;
      } else status = `<span class="status-dot muted">${c.status === 'cancelled' ? 'Cancelled · refunded' : 'Expired · refunded'}</span>`;
      return `<article class="card ch-card">
        <div class="ch-top"><span class="ch-game-ic" style="--c:${W.CATS[g.cat].color}">${icon(g.icon, 20)}</span><div class="ch-meta"><b>${W.esc(c.title)}</b><small>${g.name} · ${W.DIFF[c.difficulty]} · ${c.visibility === 'private' ? 'Private' : 'Public'}</small></div><span class="pill ${iAmCreator ? 'lime' : ''}">${iAmCreator ? 'Created' : 'Accepted'}</span></div>
        <div class="ch-facts">
          <div class="ch-fact"><small>Entry</small><b>${c.stake ? W.pts(c.stake) : 'Free'}</b></div>
          <div class="ch-fact"><small>Opponent</small><b>${other ? W.esc(other.username) : '—'}</b></div>
          <div class="ch-fact"><small>${c.status === 'open' ? 'Expires' : 'Created'}</small><b>${c.status === 'open' ? `<span data-countdown="${new Date(c.expires_at).getTime()}">${W.duration(new Date(c.expires_at) - Date.now())}</span>` : W.timeAgo(new Date(c.created_at).getTime())}</b></div>
        </div>
        <div class="ch-foot">${status}${action}</div>
      </article>`;
    };

    const previewCard = () => W.challengeCard({ id: 'preview', game_id: draft.game, title: draft.title || 'Your challenge title', description: draft.desc || 'Describe your challenge so opponents know what they’re getting into.', difficulty: draft.difficulty, stake: draft.stake, visibility: draft.visibility, expires_at: new Date(Date.now() + draft.hours * 36e5).toISOString(), creator: me(), is_mine: true });

    async function renderTab() {
      const body = root.querySelector('[data-body]');
      root.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === st.tab));
      if (st.tab === 'create') return renderCreate(body);
      body.innerHTML = `${st.tab === 'open' ? `<div class="lib-tools"><div class="chips"><button class="chip ${!st.game ? 'on' : ''}" data-gf="">All games</button>${W.PLAYABLE.map((g) => `<button class="chip ${st.game === g.id ? 'on' : ''}" data-gf="${g.id}" style="--c:${W.CATS[g.cat].color}">${icon(g.icon, 14)}${g.name}</button>`).join('')}</div></div>` : ''}<div class="ch-grid" data-list>${W.skeleton(200)}</div>`;
      let list;
      try { list = await W.rpc('list_challenges', { p_scope: st.tab === 'mine' ? 'mine' : 'open', p_game: st.game || null }); }
      catch (e) { body.querySelector('[data-list]').innerHTML = W.emptyState('swords', 'Couldn’t load challenges', W.esc(W.errMsg(e))); return; }
      if (!W.alive(root)) return;
      const box = body.querySelector('[data-list]');
      if (st.tab === 'open') {
        root.querySelector('[data-c-open]').textContent = list.length;
        box.innerHTML = list.length ? list.map(W.challengeCard).join('') : `<div class="card" style="grid-column:1/-1">${W.emptyState('swords', 'No open challenges', 'Be the first — create a challenge for other players to accept.', '<button class="btn btn-primary" data-tab="create">' + icon('plus', 16) + 'Create challenge</button>')}</div>`;
      } else {
        root.querySelector('[data-c-mine]').textContent = list.filter((c) => c.status === 'open' || c.status === 'matched').length;
        const active = list.filter((c) => c.status === 'open' || c.status === 'matched');
        const done = list.filter((c) => !(c.status === 'open' || c.status === 'matched'));
        box.outerHTML = list.length ? `
          <h3 class="sub-h">Active <span class="count">${active.length}</span></h3>
          <div class="ch-grid">${active.length ? active.map(myCard).join('') : '<p class="muted">No active challenges.</p>'}</div>
          <h3 class="sub-h">Completed <span class="count">${done.length}</span></h3>
          <div class="ch-grid">${done.length ? done.map(myCard).join('') : '<p class="muted">Nothing completed yet.</p>'}</div>`
          : `<div class="card">${W.emptyState('swords', 'No challenges yet', 'Create one, or accept an open challenge from another player.', '<button class="btn btn-primary" data-tab="create">' + icon('plus', 16) + 'Create challenge</button>')}</div>`;
      }
    }

    function renderCreate(body) {
      body.innerHTML = `
        <div class="create-grid">
          <form class="card form-card" data-form novalidate>
            <div class="field"><span class="label">Game</span><div class="game-pick">${W.PLAYABLE.map((g) => `<button type="button" data-pg="${g.id}" class="${draft.game === g.id ? 'on' : ''}" style="--c:${W.CATS[g.cat].color}">${icon(g.icon, 22)}${g.name}</button>`).join('')}</div></div>
            <div class="field"><label for="ch-title">Challenge title</label><input id="ch-title" class="input" maxlength="48" placeholder="e.g. Sub-250 or bust" value="${W.esc(draft.title)}" data-in="title"><span class="hint"><span data-tc>${draft.title.length}</span>/48</span></div>
            <div class="field"><label for="ch-desc">Description</label><textarea id="ch-desc" class="textarea" maxlength="160" placeholder="Set the tone. What should challengers know?" data-in="desc">${W.esc(draft.desc)}</textarea></div>
            <div class="field"><span class="label">Competition format</span><div class="format-pick"><button type="button" class="on"><b>${icon('swords', 16)}Head-to-head</b><small>You and one opponent play identical content. Highest verified score wins the pot.</small></button></div></div>
            <div class="form-row">
              <div class="field"><span class="label">Difficulty</span><div class="seg">${[1, 2, 3].map((d) => `<button type="button" data-df="${d}" class="${draft.difficulty === d ? 'on' : ''}">${W.diff(d)}</button>`).join('')}</div></div>
              <div class="field"><label for="ch-hours">Open for</label><select id="ch-hours" class="select" data-in="hours">${[[1, '1 hour'], [6, '6 hours'], [24, '24 hours'], [72, '3 days']].map(([v, l]) => `<option value="${v}" ${draft.hours === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
            </div>
            <div class="field"><span class="label">Entry (virtual points)</span><div class="stake-row">${[0, 100, 250, 500, 1000, 2500].map((s) => `<button type="button" data-sk="${s}" class="${draft.stake === s ? 'on' : ''}" ${s > (me().points || 0) ? 'disabled' : ''}>${s ? '<span class="coin"></span>' + W.compact(s) : 'Free'}</button>`).join('')}</div></div>
            <div class="field"><span class="label">Visibility</span><div class="seg"><button type="button" data-vis="public" class="${draft.visibility === 'public' ? 'on' : ''}">${icon('globe', 14)}Public marketplace</button><button type="button" data-vis="private" class="${draft.visibility === 'private' ? 'on' : ''}">${icon('lock', 14)}Private link</button></div></div>
            <div class="lobby-note">${icon('shield', 16)}<span>Your entry is held in escrow by the server. If nobody accepts before it expires, or you cancel, you’re refunded in full. Virtual points only.</span></div>
            <button class="btn btn-primary btn-lg" type="submit">${icon('check', 16)}Publish challenge</button>
          </form>
          <div class="preview-card"><span class="label" style="display:block;margin-bottom:10px">Live preview</span><div data-preview>${previewCard()}</div></div>
        </div>`;
    }

    async function submit() {
      draft.title = draft.title.trim();
      if (draft.title.length < 3) { W.toast('Give your challenge a title (3+ characters).', 'error'); root.querySelector('#ch-title').focus(); return; }
      const btn = root.querySelector('[data-form] [type=submit]'); btn.disabled = true;
      try {
        const id = await W.rpc('create_challenge', { p_game: draft.game, p_title: draft.title, p_description: draft.desc.trim(), p_visibility: draft.visibility, p_difficulty: draft.difficulty, p_stake: draft.stake, p_hours: draft.hours });
        W.toast('Challenge published!', 'success', 'swords');
        W.Auth.refresh();
        if (draft.visibility === 'private') shareModal(id);
        Object.assign(draft, { title: '', desc: '' });
        st.tab = 'mine'; renderTab();
      } catch (e) { W.toast(W.esc(W.errMsg(e)), 'error'); btn.disabled = false; }
    }

    function shareModal(id) {
      const url = location.href.split('#')[0].split('?')[0] + '#/challenge/' + id;
      W.modal(`<h2>Share your private challenge</h2><p class="m-sub">Only people with this link can accept it.</p><input class="input" readonly value="${W.esc(url)}" data-url><div class="m-actions"><button class="btn btn-ghost" data-close>Done</button><button class="btn btn-primary" data-copy>${icon('link', 16)}Copy link</button></div>`, {
        onMount(mEl) { mEl.querySelector('[data-copy]').onclick = async () => { try { await navigator.clipboard.writeText(url); W.toast('Link copied.', 'success', 'link'); } catch (e) { mEl.querySelector('[data-url]').select(); } }; },
      });
    }

    return {
      title: 'Challenges',
      html: `
        <div class="page-head"><div><span class="eyebrow">${icon('swords', 14)}Player marketplace</span><h1 style="margin-top:8px">Challenges</h1><p>Post a challenge with your own terms or accept one from another player. Both players get identical content and play on their own time within 24 hours.</p></div>
          <button class="btn btn-primary" data-tab="create">${icon('plus', 16)}Create challenge</button></div>
        <div class="tabs"><button data-tab="open">${icon('globe', 15)}Open challenges <span class="count" data-c-open>·</span></button><button data-tab="mine">${icon('user', 15)}My challenges <span class="count" data-c-mine>·</span></button><button data-tab="create">${icon('plus', 15)}Create</button></div>
        <div data-body></div>`,
      mount(r) {
        root = r;
        renderTab();
        const updPreview = () => { const p = root.querySelector('[data-preview]'); if (p) p.innerHTML = previewCard(); };
        root.addEventListener('click', async (e) => {
          const t = e.target;
          const tb = t.closest('[data-tab]'); if (tb) { st.tab = tb.dataset.tab; renderTab(); return; }
          const gf = t.closest('[data-gf]'); if (gf) { st.game = gf.dataset.gf; renderTab(); return; }
          const pg = t.closest('[data-pg]'); if (pg) { draft.game = pg.dataset.pg; renderTab(); return; }
          const df = t.closest('[data-df]'); if (df) { draft.difficulty = +df.dataset.df; renderTab(); return; }
          const sk = t.closest('[data-sk]'); if (sk && !sk.disabled) { draft.stake = +sk.dataset.sk; renderTab(); return; }
          const vis = t.closest('[data-vis]'); if (vis) { draft.visibility = vis.dataset.vis; renderTab(); return; }
          const sh = t.closest('[data-share]'); if (sh) return shareModal(sh.dataset.share);
          const cn = t.closest('[data-cancel]');
          if (cn) {
            const ok = await W.confirm('Cancel this challenge?', 'It will be removed from the marketplace and your entry refunded.', 'Cancel challenge', true);
            if (!ok) return;
            try { await W.rpc('cancel_challenge', { p_challenge: cn.dataset.cancel }); W.toast('Challenge cancelled — entry refunded.', 'info'); W.Auth.refresh(); }
            catch (err) { W.toast(W.esc(W.errMsg(err)), 'error'); }
            renderTab();
          }
        });
        root.addEventListener('input', (e) => {
          const k = e.target.dataset.in; if (!k) return;
          draft[k] = k === 'hours' ? +e.target.value : e.target.value;
          if (k === 'title') root.querySelector('[data-tc]').textContent = e.target.value.length;
          updPreview();
        });
        root.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
        off = W.on('challenges', () => { if (st.tab !== 'create') renderTab(); });
      },
      unmount() { if (off) off(); },
    };
  };
})(window.W);
