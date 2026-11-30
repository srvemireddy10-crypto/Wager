/* WAGER — game clients.
   Every module renders server-issued content and reports raw inputs; the server
   decides correctness and the final score.

   Module signature: (stageEl, { content, api, onDone }) => { destroy() }
     content  — public content from begin_attempt (never contains answers)
     api.action(action, data) → Promise   (server-checked step: answers, rounds)
     api.progress(obj)                     (cosmetic live progress for the opponent)
     onDone(payload)                       (wrapper submits finish_attempt) */
(function (W) {
  const G = (W.GameModules = {});

  function timers() {
    const ids = new Set();
    return {
      set(fn, ms) { const id = setTimeout(() => { ids.delete(id); fn(); }, ms); ids.add(id); return id; },
      every(fn, ms) { const id = setInterval(fn, ms); ids.add(id); return id; },
      clear() { ids.forEach((id) => clearTimeout(id)); ids.clear(); },
    };
  }

  /* ---------- Shared renderers ---------- */
  const SYM_COLORS = { circle: '#B6F34A', square: '#A78BFA', triangle: '#2DD4BF', diamond: '#FB7185', hexagon: '#E2B857', star: '#60A5FA', plus: '#F472B6', ring: '#FDE047', bolt: '#FB923C' };
  function shapeSVG(kind, color, rot = 0, scale = 1) {
    const d = {
      circle: `<circle cx="50" cy="50" r="36" fill="${color}"/>`,
      square: `<rect x="16" y="16" width="68" height="68" rx="10" fill="${color}"/>`,
      triangle: `<path d="M50 12 L90 84 H10 Z" fill="${color}" stroke="${color}" stroke-width="4" stroke-linejoin="round"/>`,
      diamond: `<path d="M50 8 L92 50 L50 92 L8 50Z" fill="${color}"/>`,
      hexagon: `<path d="M50 8 L87 29 V71 L50 92 L13 71 V29Z" fill="${color}"/>`,
      star: `<path d="m50 8 12.5 26 28.5 4-20.7 20 4.9 28.4L50 73l-25.2 13.4 4.9-28.4L9 38l28.5-4z" fill="${color}"/>`,
      plus: `<path d="M38 10h24v28h28v24H62v28H38V62H10V38h28z" fill="${color}"/>`,
      ring: `<circle cx="50" cy="50" r="30" fill="none" stroke="${color}" stroke-width="14"/>`,
      bolt: `<path d="M58 6 18 56h28l-6 38 42-52H54z" fill="${color}"/>`,
      arrow: `<path d="M50 8 L84 46 H63 V92 H37 V46 H16Z" fill="${color}"/>`,
    }[kind] || '';
    const z = Math.max(0.2, Math.min(1.2, Number(scale) || 1));
    return `<svg viewBox="0 0 100 100" aria-hidden="true"><g transform="rotate(${Number(rot) || 0} 50 50) translate(50 50) scale(${z}) translate(-50 -50)">${d}</g></svg>`;
  }
  W.shapeSVG = shapeSVG;
  const MEM_COLORS = { red: '#F87171', orange: '#FB923C', yellow: '#FDE047', green: '#4ADE80', teal: '#2DD4BF', blue: '#60A5FA', purple: '#A78BFA', pink: '#F472B6', white: '#F5F5F4' };
  const dotsSVG = (n, color) => {
    n = Math.max(1, Math.min(16, Number(n) || 1));
    const cols = n <= 4 ? 2 : n <= 9 ? 3 : 4, rows = Math.ceil(n / cols), gap = 100 / (Math.max(cols, rows) + 1);
    let s = '';
    for (let i = 0; i < n; i++) { const c = i % cols, r = Math.floor(i / cols); s += `<circle cx="${50 + (c - (cols - 1) / 2) * gap}" cy="${50 + (r - (rows - 1) / 2) * gap}" r="${Math.min(9, gap / 2.6)}" fill="${color}"/>`; }
    return `<svg viewBox="0 0 100 100" aria-hidden="true">${s}</svg>`;
  };
  const safeColor = (c) => (/^#[0-9A-Fa-f]{6}$/.test(c) ? c : '#B6F34A');
  const tileHTML = (t) => {
    if (!t) return '';
    if (t.t === 'num') return W.esc(t.v);
    if (t.t === 'txt') return `<span class="pt-txt">${W.esc(t.v)}</span>`;
    if (t.t === 'shape') return shapeSVG(t.s, safeColor(t.c), 0, t.z);
    if (t.t === 'arrow') return shapeSVG('arrow', safeColor(t.c), t.r);
    if (t.t === 'dots') return dotsSVG(t.n, safeColor(t.c));
    return '';
  };
  const symHTML = (k) => {
    k = String(k);
    if (/^[0-9A-Z]$/.test(k)) return W.esc(k);
    if (k.startsWith('c:')) return `<span class="mm-swatch" style="background:${MEM_COLORS[k.slice(2)] || '#888'}"></span>`;
    if (/^g\d+$/.test(k)) return '<span class="mm-cell"></span>';
    return shapeSVG(k, SYM_COLORS[k] || '#B6F34A');
  };
  const setMode = (api, text) => api.mode && api.mode(text);

  /* ======================= REACTION TEST ======================= */
  // Server issues the wait schedule; the client measures reaction times, which the
  // server then checks against its own clock.
  G.reaction = function (stage, { content, api, onDone }) {
    const T = timers();
    const rounds = content.rounds || [];
    const N = rounds.length || 5;
    const mode = content.mode || 'classic';
    let round = 0, state = 'idle', t0 = 0;
    const times = [], clean = [];
    setMode(api, { classic: 'Classic', color: 'Color hunt', shape: 'Shape hunt' }[mode] || 'Classic');
    stage.innerHTML = `
      <div class="g-hud">
        <div><span class="lbl">Round</span><b data-r>1/${N}</b></div>
        <div><span class="lbl">Last</span><b data-last>—</b></div>
        <div><span class="lbl">Average</span><b data-avg>—</b></div>
        <div><span class="lbl">Best</span><b data-best>—</b></div>
      </div>
      <button class="rt-pad idle" data-pad aria-label="Reaction pad">
        <div class="rt-inner"><div class="rt-icon" data-icon>${W.icon('zap', 44)}</div><div class="rt-title" data-title>Get ready…</div><div class="rt-sub" data-sub>${mode === 'classic' ? 'Click or press Space the moment the panel turns green' : 'Each round names its target — hit only that'}</div></div>
      </button>
      <div class="rt-dots">${'<i></i>'.repeat(N)}</div>`;
    const $ = (s) => stage.querySelector(s);
    const pad = $('[data-pad]');
    const setPad = (cls, t, s, iconHtml) => {
      pad.className = 'rt-pad ' + cls; pad.style.removeProperty('--fc');
      $('[data-title]').textContent = t; $('[data-sub]').innerHTML = s || '';
      $('[data-icon]').innerHTML = iconHtml == null ? W.icon('zap', 44) : iconHtml;
    };
    const targetOf = (r) => r.target || { n: 'green', c: '#B6F34A' };
    const instruction = (r) => {
      const tg = targetOf(r);
      if (mode === 'shape') return `Hit only on the <span class="rt-mini">${shapeSVG(tg.s, safeColor(tg.c))}</span>`;
      if (mode === 'color') return `Hit only on <b style="color:${safeColor(tg.c)}">${W.esc(String(tg.n).toUpperCase())}</b>`;
      return 'Wait for green — ignore yellow decoys';
    };
    // Shows a signal (decoy or target): colors fill the pad, shapes appear large on a neutral pad.
    const showSignal = (sig, isTarget) => {
      if (mode === 'shape') { setPad('show', '', '', `<div class="rt-big">${shapeSVG(sig.s, safeColor(sig.c))}</div>`); return; }
      if (mode === 'classic') { if (isTarget) setPad('go', 'CLICK!', ''); else setPad('decoy', '', '', ''); return; }
      setPad('flash', '', '', ''); pad.style.setProperty('--fc', safeColor(sig.c));
    };
    const hud = () => {
      $('[data-r]').textContent = `${Math.min(round + 1, N)}/${N}`;
      const vals = times.map((v) => (v == null ? 500 : v));
      if (vals.length) {
        const last = times[times.length - 1];
        $('[data-last]').textContent = last == null ? 'early' : last + ' ms';
        $('[data-avg]').textContent = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) + ' ms';
      }
      if (clean.length) $('[data-best]').textContent = Math.min(...clean) + ' ms';
      api.progress({ phase: 'playing', label: `Round ${Math.min(round + 1, N)}/${N}` });
    };
    const mark = (bad) => { const dot = stage.querySelectorAll('.rt-dots i')[round - 1]; if (dot) dot.classList.add(bad ? 'bad' : 'ok'); };

    function next() {
      if (round >= N) return finish();
      hud();
      state = 'waiting';
      const r = rounds[round];
      const waitPad = () => setPad('wait', 'Wait…', instruction(r), mode === 'shape' ? `<div class="rt-goal">${shapeSVG(targetOf(r).s, safeColor(targetOf(r).c))}</div>` : null);
      waitPad();
      const decoys = r.decoys || (r.decoy_at != null ? [{ at: r.decoy_at, n: 'yellow', c: '#E2B857' }] : []);
      decoys.forEach((d) => {
        T.set(() => {
          if (state !== 'waiting') return;
          state = 'decoy'; showSignal(d, false);
          W.beep(420, 0.05, 'triangle', 0.03);
          T.set(() => { if (state === 'decoy') { state = 'waiting'; waitPad(); } }, r.decoy_ms || 650);
        }, d.at);
      });
      T.set(go, r.delay);
    }
    function go() {
      if (state !== 'waiting' && state !== 'decoy') return;
      state = 'go'; showSignal(targetOf(rounds[round]), true); t0 = performance.now();
      W.beep(880, 0.06, 'square', 0.03);
    }
    function hit() {
      if (state === 'waiting' || state === 'decoy') {
        T.clear(); times.push(null); round++; mark(true); hud();
        state = 'penalty'; setPad('early', 'Too early!', '+500 ms penalty · next round starting');
        W.beep(160, 0.22, 'sawtooth', 0.04);
        T.set(next, 1500);
      } else if (state === 'go') {
        const ms = Math.round(performance.now() - t0);
        times.push(ms); clean.push(ms); round++; mark(false); hud();
        state = 'result'; setPad('done', ms + ' ms', round < N ? 'Nice. Next round starting…' : 'Submitting to server…');
        W.beep(1250, 0.05);
        T.set(next, 1100);
      }
    }
    function finish() { state = 'over'; onDone({ times }); }
    const onKey = (e) => { if (e.code === 'Space' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) hit(); } };
    pad.addEventListener('pointerdown', (e) => { e.preventDefault(); hit(); });
    pad.addEventListener('keydown', (e) => e.preventDefault());
    document.addEventListener('keydown', onKey);
    T.set(next, 500);
    return { destroy() { T.clear(); document.removeEventListener('keydown', onKey); } };
  };

  /* ======================= MEMORY MASTER ======================= */
  // The server reveals one sequence at a time and judges each reproduction.
  G.memory = function (stage, { content, api, onDone }) {
    const T = timers();
    const pool = content.pool || [];
    const showMs = content.show_ms || 760;
    let seq = content.seq || [], len = content.len || 3, lives = content.lives ?? 2, score = content.score || 0;
    let input = [], phase = 'idle', busy = false, over = false;
    const mode = content.mode || (pool.some((k) => !/^\d$/.test(k)) ? 'symbols' : 'digits');
    const spatial = /^grid/.test(mode);
    const cols = content.cols || (pool.length > 9 ? 4 : 3);
    setMode(api, { digits: 'Digits', letters: 'Letters', symbols: 'Symbols', colors: 'Colors', grid: 'Spatial grid 3×3', grid16: 'Spatial grid 4×4', mixed: 'Digits + symbols' }[mode] || '');
    stage.innerHTML = `
      <div class="g-hud">
        <div><span class="lbl">Sequence</span><b data-len>${len}</b></div>
        <div><span class="lbl">Lives</span><div class="hearts" data-lives></div></div>
        <div><span class="lbl">Score</span><b data-score>${score}</b></div>
      </div>
      <div class="mm-display${spatial ? ' small' : ''}" data-disp><span class="msg">Watch closely…</span></div>
      <div class="mm-slots" data-slots></div>
      <div class="mm-pad${spatial ? ' grid' : ''}" style="--cols:${cols}">${pool.map((k, i) => `<button class="mm-key" data-k="${i}" disabled aria-label="${spatial ? 'Cell ' + (i + 1) : W.esc(k)}">${spatial ? '' : symHTML(k)}</button>`).join('')}</div>`;
    const $ = (s) => stage.querySelector(s);
    const disp = $('[data-disp]');
    const keys = Array.from(stage.querySelectorAll('.mm-key'));
    const hud = () => {
      $('[data-len]').textContent = Math.min(len, 12);
      $('[data-score]').textContent = score;
      $('[data-lives]').innerHTML = [0, 1].map((i) => `<span class="${i < lives ? '' : 'off'}">${W.icon('heart', 16)}</span>`).join('');
      api.progress({ phase: 'playing', label: `Sequence ${Math.min(len, 12)} · ${lives} ${lives === 1 ? 'life' : 'lives'}` });
    };
    const slots = (bad) => {
      $('[data-slots]').innerHTML = seq.map((k, i) => {
        let cls = 'mm-slot', inner = '';
        if (i < input.length) { inner = symHTML(input[i]); cls += input[i] === seq[i] && !(bad && i === input.length - 1) ? ' ok' : ' bad'; }
        else if (i === input.length && phase === 'input') cls += ' cur';
        return `<span class="${cls}">${inner}</span>`;
      }).join('');
    };
    const setKeys = (on) => keys.forEach((k) => (k.disabled = !on));

    function play() {
      phase = 'show'; input = []; setKeys(false); hud(); slots();
      const base = 'mm-display' + (spatial ? ' small' : '');
      disp.className = base; disp.innerHTML = `<span class="msg">${spatial ? 'Watch the grid…' : 'Watch closely…'}</span>`;
      seq.forEach((k, i) => {
        T.set(() => {
          if (spatial) { const key = keys[pool.indexOf(k)]; if (key) key.classList.add('lit'); }
          else { disp.className = base + ' flash'; disp.innerHTML = symHTML(k); }
          const s = stage.querySelectorAll('.mm-slot')[i]; if (s) s.classList.add('shown');
          W.beep(440 + pool.indexOf(k) * 45, 0.12, 'sine', 0.04);
        }, 700 + i * showMs);
        T.set(() => {
          if (spatial) keys.forEach((key) => key.classList.remove('lit'));
          else { disp.className = base; disp.innerHTML = ''; }
        }, 700 + i * showMs + showMs * 0.72);
      });
      T.set(() => { phase = 'input'; setKeys(true); slots(); disp.innerHTML = '<span class="msg">Your turn</span>'; }, 700 + seq.length * showMs + 150);
    }
    async function submit(mistake) {
      phase = 'judging'; busy = true; setKeys(false);
      try {
        const r = await api.action('round', { response: input });
        if (over) return;
        lives = r.lives; len = r.len; score = r.score;
        disp.className = 'mm-display' + (spatial ? ' small ' : ' ') + (r.correct ? 'ok' : 'bad');
        disp.innerHTML = `<span class="msg">${r.correct ? (r.done ? 'Perfect! Maximum length reached' : 'Perfect! Length ' + len + ' next') : r.done ? 'Out of lives' : 'Wrong — one life left'}</span>`;
        W.beep(r.correct ? 980 : 150, r.correct ? 0.1 : 0.25, r.correct ? 'triangle' : 'sawtooth', 0.04);
        hud();
        if (r.done) return T.set(() => onDone({}), 1200);
        T.set(() => { seq = r.next_seq || []; play(); }, mistake ? 1700 : 1300);
      } catch (e) {
        W.toast(W.esc(W.errMsg(e)), 'error');
        if (/too fast/i.test(W.errMsg(e))) { input = []; phase = 'input'; setKeys(true); slots(); }
      } finally { busy = false; }
    }
    function press(i) {
      if (phase !== 'input' || busy) return;
      const key = keys[i]; key.classList.add('press'); setTimeout(() => key.classList.remove('press'), 120);
      const k = pool[i];
      input.push(k);
      const ok = k === seq[input.length - 1];
      disp.className = 'mm-display' + (spatial ? ' small ' : ' ') + (ok ? 'ok' : 'bad'); disp.innerHTML = spatial ? `<span class="msg">${input.length}/${seq.length}</span>` : symHTML(k);
      if (ok) W.beep(520 + i * 50, 0.07, 'sine', 0.035);
      slots(!ok);
      if (!ok) return submit(true);
      if (input.length === seq.length) submit(false);
    }
    keys.forEach((k, i) => k.addEventListener('click', () => press(i)));
    const onKey = (e) => {
      if (phase !== 'input' || e.key.length !== 1) return;
      const i = spatial ? (/^[1-9]$/.test(e.key) && pool.length === 9 ? +e.key - 1 : -1) : pool.indexOf(e.key.toUpperCase());
      if (i >= 0) press(i);
    };
    document.addEventListener('keydown', onKey);
    hud();
    if (!seq.length || lives <= 0) T.set(() => onDone({}), 300); else T.set(play, 300);
    return { destroy() { over = true; T.clear(); document.removeEventListener('keydown', onKey); } };
  };

  /* ======================= MENTAL MATH ======================= */
  // One problem at a time; the server checks each answer and times it with its own clock.
  G.math = function (stage, { content, api, onDone }) {
    const T = timers();
    const DURATION = (content.duration_s || 60) * 1000;
    let cur = content.problem, score = content.score || 0, streak = content.streak || 0, correct = content.correct || 0;
    let busy = false, over = false;
    const start = performance.now() - (content.elapsed_ms || 0);
    stage.innerHTML = `
      <div class="timebar" data-tb><i style="width:100%"></i></div>
      <div class="g-hud">
        <div><span class="lbl">Time</span><b data-time>60.0</b></div>
        <div><span class="lbl">Score</span><b data-pts>${score}</b></div>
        <div><span class="lbl">Correct</span><b data-c>${correct}</b></div>
        <div><span class="lbl">Streak</span><b data-s>${streak}</b></div>
      </div>
      <div class="stage-center" style="gap:6px">
        <div class="mx-tier" data-tier title="Problem difficulty"></div>
        <div class="mx-problem" data-q></div>
        <input class="mx-input" data-in inputmode="numeric" autocomplete="off" aria-label="Your answer" />
        <div class="mx-feed" data-feed>&nbsp;</div>
        <div class="hint">Answers submit automatically when complete · Enter to submit · Esc to skip</div>
      </div>`;
    const $ = (s) => stage.querySelector(s);
    const inp = $('[data-in]');
    const hud = () => { $('[data-pts]').textContent = Math.min(1000, score); $('[data-c]').textContent = correct; $('[data-s]').textContent = streak; api.progress({ phase: 'playing', label: `${correct} correct` }); };
    const fmtQ = (q) => W.esc(q).replace(/ ([+−×÷=]) /g, ' <span class="op">$1</span> ').replace(/ of /, ' <span class="op">of</span> ').replace(/([√²³%?])/g, '<span class="op">$1</span>');
    const show = () => {
      if (!cur) return finish();
      const q = cur.q != null ? String(cur.q) : `${cur.a} ${cur.op} ${cur.b}`;
      const el = $('[data-q]');
      el.className = 'mx-problem' + (q.length > 13 ? ' xlong' : q.length > 9 ? ' long' : '');
      el.innerHTML = fmtQ(q);
      $('[data-tier]').innerHTML = cur.t ? Array.from({ length: 7 }, (_, i) => `<i class="${i < cur.t ? 'on' : ''}"></i>`).join('') : '';
      inp.value = ''; inp.className = 'mx-input'; inp.disabled = false; inp.focus();
    };
    const feed = (html, cls) => { const f = $('[data-feed]'); f.innerHTML = html; f.className = 'mx-feed ' + cls; };
    async function send(v) {
      if (busy || over || !cur) return;
      busy = true; inp.disabled = true;
      try {
        const r = await api.action('answer', { i: cur.i, v: v === null ? null : String(v) });
        if (over) return;
        if (r.expired) return finish();
        score = r.score; streak = r.streak;
        if (r.correct) { correct++; inp.className = 'mx-input ok'; feed(`Correct${streak >= 3 ? ` · ${streak} streak` : ''}`, 'lime'); W.beep(900 + Math.min(streak, 8) * 40, 0.06, 'sine', 0.035); }
        else { inp.className = 'mx-input bad'; feed(`${v === null ? 'Skipped' : 'Wrong'} — answer was ${W.esc(r.answer)} · −10`, 'red'); W.beep(170, 0.18, 'sawtooth', 0.035); }
        hud();
        cur = r.next;
        T.set(() => { busy = false; show(); }, r.correct ? 120 : 480);
      } catch (e) {
        busy = false; inp.disabled = false; inp.focus();
        W.toast(W.esc(W.errMsg(e)), 'error');
      }
    }
    inp.addEventListener('input', () => {
      inp.value = inp.value.replace(/[^0-9]/g, '').slice(0, 7);
      if (cur && inp.value.length >= cur.len) send(inp.value);
    });
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && inp.value !== '') send(inp.value);
      if (e.key === 'Escape') { e.preventDefault(); send(null); }
    });
    stage.addEventListener('pointerdown', (e) => { if (e.target !== inp) setTimeout(() => inp.focus(), 0); });
    T.every(() => {
      const left = Math.max(0, DURATION - (performance.now() - start));
      $('[data-time]').textContent = (left / 1000).toFixed(1);
      $('[data-tb] i').style.width = (left / DURATION) * 100 + '%';
      $('[data-tb]').classList.toggle('low', left < 10000);
      if (left <= 0) finish();
    }, 100);
    function finish() { if (over) return; over = true; T.clear(); inp.disabled = true; onDone({}); }
    show();
    return { destroy() { over = true; T.clear(); } };
  };

  /* ======================= TYPING RACE ======================= */
  // Server picks the passage and times the run from its own start timestamp.
  G.typing = function (stage, { content, api, onDone }) {
    const T = timers();
    const text = content.text || '';
    const LIMIT = (content.limit_s || 120) * 1000;
    const begun = performance.now();
    let started = 0, keystrokes = 0, errors = 0, over = false, prev = '';
    setMode(api, { sentences: 'Sentences', passage: 'Passage', generated: 'Story mode', words: 'Word drill', wordmix: 'Hard words + numbers' }[content.mode] || '');
    stage.innerHTML = `
      <div class="g-hud">
        <div><span class="lbl">WPM</span><b data-wpm>0</b></div>
        <div><span class="lbl">Accuracy</span><b data-acc>100%</b></div>
        <div><span class="lbl">Time</span><b data-time>0.0s</b></div>
        <div><span class="lbl">Progress</span><b data-prog>0%</b></div>
      </div>
      <div class="ty-box" data-box>
        <div class="ty-text" data-text>${text.split('').map((ch) => `<span>${W.esc(ch)}</span>`).join('')}</div>
        <textarea class="ty-input" data-in autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" aria-label="Type the passage"></textarea>
      </div>
      <div class="progress ty-progress"><i data-bar style="width:0%"></i></div>
      <div class="ty-hint" data-hint>Start typing — the official clock started when the passage appeared.</div>`;
    const $ = (s) => stage.querySelector(s);
    const inp = $('[data-in]'), box = $('[data-box]');
    const spans = Array.from(stage.querySelectorAll('.ty-text span'));
    const focus = () => inp.focus({ preventScroll: true });
    box.addEventListener('click', focus);
    inp.addEventListener('focus', () => box.classList.add('focus'));
    inp.addEventListener('blur', () => { box.classList.remove('focus'); if (!over) $('[data-hint]').textContent = 'Click the passage to keep typing.'; });
    inp.addEventListener('paste', (e) => e.preventDefault());
    inp.addEventListener('drop', (e) => e.preventDefault());
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });
    const elapsed = () => performance.now() - begun;
    const correctChars = (v) => { let n = 0; for (let i = 0; i < v.length; i++) if (v[i] === text[i]) n++; return n; };
    const wpm = (v) => { const min = elapsed() / 60000; return min > 0.02 ? Math.round(correctChars(v) / 5 / min) : 0; };
    const render = (v) => {
      for (let i = 0; i < spans.length; i++) spans[i].className = i < v.length ? (v[i] === text[i] ? 'ok' : 'bad') : i === v.length ? 'cur' : '';
      const pct = Math.round((v.length / text.length) * 100);
      $('[data-prog]').textContent = pct + '%';
      $('[data-bar]').style.width = pct + '%';
      $('[data-acc]').textContent = keystrokes ? Math.round(((keystrokes - errors) / keystrokes) * 100) + '%' : '100%';
      api.progress({ phase: 'playing', label: `${pct}% typed` });
    };
    inp.addEventListener('input', () => {
      if (over) return;
      let v = inp.value.replace(/\n/g, '');
      if (v.length > text.length) v = v.slice(0, text.length);
      inp.value = v;
      if (!started && v.length) { started = performance.now(); $('[data-hint]').textContent = 'Keep going — backspace fixes mistakes.'; }
      if (v.length > prev.length) {
        for (let i = prev.length; i < v.length; i++) { keystrokes++; if (v[i] !== text[i]) errors++; }
        W.beep(v[v.length - 1] === text[v.length - 1] ? 1500 : 220, 0.015, 'square', 0.012);
      }
      prev = v;
      render(v);
      if (v.length === text.length) finish();
    });
    T.every(() => {
      if (over) return;
      $('[data-time]').textContent = (elapsed() / 1000).toFixed(1) + 's';
      $('[data-wpm]').textContent = wpm(inp.value);
      if (elapsed() >= LIMIT) finish();
    }, 100);
    function finish() { if (over) return; over = true; T.clear(); inp.disabled = true; onDone({ typed: inp.value, keystrokes, errors }); }
    render('');
    setTimeout(focus, 50);
    return { destroy() { over = true; T.clear(); } };
  };

  /* ======================= PATTERN RECOGNITION ======================= */
  // Puzzles arrive one at a time without answers; the server judges each choice.
  G.pattern = function (stage, { content, api, onDone }) {
    const T = timers();
    const TOTAL = content.total || 10;
    let cur = content.puzzle, correct = content.correct || 0, locked = false, over = false;
    const start = performance.now();
    stage.innerHTML = `
      <div class="g-hud">
        <div><span class="lbl">Puzzle</span><b data-r>1/${TOTAL}</b></div>
        <div><span class="lbl">Correct</span><b data-c>${correct}</b></div>
        <div><span class="lbl">Time</span><b data-t>0s</b></div>
      </div>
      <div class="progress" style="margin-bottom:22px"><i data-bar style="width:0%"></i></div>
      <div class="pt-prompt" data-p></div>
      <div class="pt-seq" data-seq></div>
      <div class="pt-opts" data-opts></div>`;
    const $ = (s) => stage.querySelector(s);
    function show() {
      if (!cur) return finish();
      locked = false;
      $('[data-r]').textContent = `${cur.i + 1}/${TOTAL}`;
      $('[data-bar]').style.width = (cur.i / TOTAL) * 100 + '%';
      $('[data-p]').textContent = cur.prompt;
      const odd = !cur.tiles || !cur.tiles.length;
      const fam = String(cur.fam || '');
      setMode(api, fam.startsWith('num') ? 'Number sequence' : fam.startsWith('odd') ? 'Odd one out' : { letters: 'Letter sequence', shape: 'Shapes & colors', rotation: 'Rotation', count: 'Counting', size: 'Sizes' }[fam] || '');
      $('[data-seq]').innerHTML = odd ? '' : cur.tiles.map((t, i) => `<div class="pt-tile" style="animation-delay:${i * 60}ms">${tileHTML(t)}</div>`).join('') + `<div class="pt-tile q" style="animation-delay:300ms">?</div>`;
      $('[data-seq]').hidden = odd;
      $('[data-opts]').className = 'pt-opts' + (odd ? ' odd' : '');
      $('[data-opts]').innerHTML = cur.opts.map((o, i) => `<button class="pt-opt" data-o="${i}"><span class="k">${i + 1}</span>${tileHTML(o)}</button>`).join('');
      stage.querySelectorAll('.pt-opt').forEach((b) => b.addEventListener('click', () => choose(+b.dataset.o)));
      api.progress({ phase: 'playing', label: `Puzzle ${cur.i + 1}/${TOTAL}` });
    }
    async function choose(i) {
      if (locked || over || !cur) return;
      locked = true;
      const btns = stage.querySelectorAll('.pt-opt');
      btns.forEach((b) => (b.disabled = true));
      try {
        const r = await api.action('answer', { i: cur.i, choice: String(i) });
        if (over) return;
        if (r.expired) return finish();
        correct = r.correct_count;
        if (r.correct) W.beep(980, 0.08, 'triangle', 0.04); else W.beep(170, 0.2, 'sawtooth', 0.035);
        btns[r.ans] && btns[r.ans].classList.add('ok');
        if (!r.correct) btns[i].classList.add('bad');
        $('[data-c]').textContent = correct;
        $('[data-bar]').style.width = ((cur.i + 1) / TOTAL) * 100 + '%';
        cur = r.next;
        T.set(() => (r.done || !cur ? finish() : show()), r.correct ? 650 : 1100);
      } catch (e) {
        W.toast(W.esc(W.errMsg(e)), 'error');
        locked = false; btns.forEach((b) => (b.disabled = false));
      }
    }
    const onKey = (e) => { const n = Number(e.key); if (n >= 1 && n <= 4) choose(n - 1); };
    document.addEventListener('keydown', onKey);
    T.every(() => { $('[data-t]').textContent = Math.floor((performance.now() - start) / 1000) + 's'; }, 250);
    function finish() { if (over) return; over = true; T.clear(); onDone({}); }
    show();
    return { destroy() { over = true; T.clear(); document.removeEventListener('keydown', onKey); } };
  };

  /* ================= LOGIC PUZZLES + KNOWLEDGE QUIZ ================= */
  // One question at a time. Each has its own clock, which the server measures from
  // the moment it revealed the question; a client timeout is sent as choice "x".
  const LOGIC_FAMS = { order: 'Ordering', days: 'Calendar', dir: 'Directions', syl: 'Syllogism', position: 'Positions', clock: 'Clock', cipher: 'Codes', weights: 'Balance', oddword: 'Odd word out', chain: 'Number chain', rate: 'Rates' };
  function quiz(kind) {
    return function (stage, { content, api, onDone }) {
      const T = timers();
      const TOTAL = content.total || 10;
      const REVEAL = content.reveal_ms || 900;
      let cur = content.item, correct = content.correct || 0, points = content.points || 0;
      let locked = false, over = false, qStart = 0, limit = 15000;
      stage.innerHTML = `
        <div class="timebar" data-tb><i style="width:100%"></i></div>
        <div class="g-hud">
          <div><span class="lbl">${kind === 'logic' ? 'Puzzle' : 'Question'}</span><b data-r>1/${TOTAL}</b></div>
          <div><span class="lbl">Correct</span><b data-c>${correct}</b></div>
          <div><span class="lbl">Points</span><b data-pts>${points}</b></div>
          <div><span class="lbl">Time</span><b data-time>—</b></div>
        </div>
        <div class="qz-card"><div class="qz-tags" data-tags></div><div class="qz-prompt" data-p></div></div>
        <div class="qz-opts" data-opts></div>
        <div class="mx-feed qz-feed" data-feed>&nbsp;</div>`;
      const $ = (s) => stage.querySelector(s);
      const feed = (html, cls) => { const f = $('[data-feed]'); f.innerHTML = html; f.className = 'mx-feed qz-feed ' + (cls || ''); };
      function show() {
        if (!cur) return finish();
        locked = false;
        limit = (cur.secs || 15) * 1000;
        qStart = performance.now();
        const label = kind === 'logic' ? LOGIC_FAMS[cur.fam] || 'Logic' : cur.cat || 'General';
        setMode(api, label);
        $('[data-r]').textContent = `${cur.i + 1}/${TOTAL}`;
        $('[data-tags]').innerHTML = `<span class="pill">${W.esc(label)}</span><span class="qz-tier" title="Difficulty">${[1, 2, 3, 4, 5, 6].slice(0, kind === 'logic' ? 6 : 3).map((n) => `<i class="${n <= (cur.tier || 1) ? 'on' : ''}"></i>`).join('')}</span>`;
        $('[data-p]').textContent = cur.prompt;
        $('[data-opts]').className = 'qz-opts' + (cur.opts.length === 3 ? ' three' : '');
        $('[data-opts]').innerHTML = cur.opts.map((o, i) => `<button class="qz-opt" data-o="${i}"><span class="k">${i + 1}</span><span class="t">${W.esc(o)}</span></button>`).join('');
        stage.querySelectorAll('.qz-opt').forEach((b) => b.addEventListener('click', () => choose(+b.dataset.o)));
        feed('&nbsp;');
        api.progress({ phase: 'playing', label: `${kind === 'logic' ? 'Puzzle' : 'Question'} ${cur.i + 1}/${TOTAL}` });
      }
      async function choose(i) {
        if (locked || over || !cur) return;
        if (i !== 'x' && (i < 0 || i >= cur.opts.length)) return;
        locked = true;
        const btns = stage.querySelectorAll('.qz-opt');
        btns.forEach((b) => (b.disabled = true));
        try {
          const r = await api.action('answer', { i: cur.i, choice: String(i) });
          if (over) return;
          if (r.expired) return finish();
          correct = r.correct_count; points = r.points;
          if (btns[r.ans]) btns[r.ans].classList.add('ok');
          if (!r.correct && i !== 'x' && btns[i]) btns[i].classList.add('bad');
          if (r.correct) { feed(`Correct · +${r.gained}`, 'lime'); W.beep(980, 0.08, 'triangle', 0.04); }
          else { feed(r.timed_out ? 'Time’s up' : 'Not quite', 'red'); W.beep(170, 0.2, 'sawtooth', 0.035); }
          $('[data-c]').textContent = correct; $('[data-pts]').textContent = points;
          cur = r.next;
          T.set(() => (r.done || !cur ? finish() : show()), REVEAL);
        } catch (e) {
          W.toast(W.esc(W.errMsg(e)), 'error');
          locked = false; btns.forEach((b) => (b.disabled = false));
        }
      }
      const onKey = (e) => { const n = Number(e.key); if (n >= 1 && n <= 4) choose(n - 1); };
      document.addEventListener('keydown', onKey);
      T.every(() => {
        if (locked || !cur) return;
        const left = Math.max(0, limit - (performance.now() - qStart));
        $('[data-time]').textContent = (left / 1000).toFixed(1) + 's';
        $('[data-tb] i').style.width = (left / limit) * 100 + '%';
        $('[data-tb]').classList.toggle('low', left < 5000);
        if (left <= 0) choose('x');
      }, 100);
      function finish() { if (over) return; over = true; T.clear(); onDone({}); }
      show();
      return { destroy() { over = true; T.clear(); document.removeEventListener('keydown', onKey); } };
    };
  }
  G.logic = quiz('logic');
  G.trivia = quiz('trivia');
})(window.W);
