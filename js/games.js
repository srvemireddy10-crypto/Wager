/* WAGER — playable game modules.
   Each module: (stageEl, { difficulty, onFinish }) => { destroy() }
   onFinish({ score: 0..1000, stats: [{label, value}], headline }) */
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

  /* ======================= REACTION TEST ======================= */
  G.reaction = function (stage, { difficulty, onFinish }) {
    const T = timers();
    const ROUNDS = 5;
    let round = 0, state = 'idle', t0 = 0, falseStarts = 0;
    const times = [], clean = [];

    stage.innerHTML = `
      <div class="g-hud">
        <div><span class="lbl">Round</span><b data-r>1/${ROUNDS}</b></div>
        <div><span class="lbl">Last</span><b data-last>—</b></div>
        <div><span class="lbl">Average</span><b data-avg>—</b></div>
        <div><span class="lbl">Best</span><b data-best>—</b></div>
      </div>
      <button class="rt-pad idle" data-pad aria-label="Reaction pad">
        <div class="rt-inner"><div class="rt-icon">${W.icon('zap', 44)}</div><div class="rt-title" data-title>Get ready…</div><div class="rt-sub" data-sub>Click or press Space the moment the panel turns green</div></div>
      </button>
      <div class="rt-dots">${'<i></i>'.repeat(ROUNDS)}</div>`;
    const $ = (s) => stage.querySelector(s);
    const pad = $('[data-pad]');
    const setPad = (cls, t, s) => { pad.className = 'rt-pad ' + cls; $('[data-title]').textContent = t; $('[data-sub]').textContent = s; };
    const hud = () => {
      $('[data-r]').textContent = `${Math.min(round + 1, ROUNDS)}/${ROUNDS}`;
      if (times.length) {
        $('[data-last]').textContent = times[times.length - 1] + ' ms';
        $('[data-avg]').textContent = Math.round(times.reduce((a, b) => a + b, 0) / times.length) + ' ms';
      }
      if (clean.length) $('[data-best]').textContent = Math.min(...clean) + ' ms';
    };
    const mark = (bad) => {
      const dot = stage.querySelectorAll('.rt-dots i')[round - 1];
      if (dot) dot.classList.add(bad ? 'bad' : 'ok');
    };

    function next() {
      if (round >= ROUNDS) return finish();
      hud();
      state = 'waiting';
      setPad('wait', 'Wait for green…', 'Don’t click yet');
      const delay = W.rand(1300, 3800);
      if (difficulty === 3 && Math.random() < 0.5) {
        T.set(() => {
          if (state !== 'waiting') return;
          state = 'decoy';
          setPad('decoy', 'Not yet!', 'Decoy signal — keep waiting');
          W.beep(420, 0.05, 'triangle', 0.03);
          T.set(() => { if (state !== 'decoy') return; state = 'waiting'; setPad('wait', 'Wait for green…', 'Don’t click yet'); T.set(go, W.rand(700, 1700)); }, 650);
        }, delay * 0.55);
      } else T.set(go, delay);
    }
    function go() {
      if (state !== 'waiting') return;
      state = 'go';
      setPad('go', 'CLICK!', '');
      t0 = performance.now();
      W.beep(880, 0.06, 'square', 0.03);
    }
    function hit() {
      if (state === 'waiting' || state === 'decoy') {
        T.clear(); falseStarts++; times.push(500); round++; mark(true); hud();
        state = 'penalty';
        setPad('early', 'Too early!', '+500 ms penalty · next round starting');
        W.beep(160, 0.22, 'sawtooth', 0.04);
        T.set(next, 1500);
      } else if (state === 'go') {
        const ms = Math.round(performance.now() - t0);
        times.push(ms); clean.push(ms); round++; mark(false); hud();
        state = 'result';
        setPad('done', ms + ' ms', round < ROUNDS ? 'Nice. Next round starting…' : 'Calculating your score…');
        W.beep(1250, 0.05);
        T.set(next, 1100);
      }
    }
    function finish() {
      state = 'over';
      const avg = Math.round(times.reduce((a, b) => a + b, 0) / times.length);
      const best = clean.length ? Math.min(...clean) : 500;
      const score = Math.round(W.clamp((520 - avg) * 2.8, 0, 1000));
      onFinish({ score, headline: `${avg} ms average`, stats: [{ label: 'Average', value: avg + ' ms' }, { label: 'Fastest', value: best + ' ms' }, { label: 'False starts', value: falseStarts }, { label: 'Rounds', value: ROUNDS }] });
    }
    const onKey = (e) => { if (e.code === 'Space' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) hit(); } };
    pad.addEventListener('pointerdown', (e) => { e.preventDefault(); hit(); });
    pad.addEventListener('keydown', (e) => e.preventDefault());
    document.addEventListener('keydown', onKey);
    T.set(next, 500);
    return { destroy() { T.clear(); document.removeEventListener('keydown', onKey); } };
  };

  /* ======================= MEMORY MASTER ======================= */
  const SYMS = [
    ['circle', '#B6F34A'], ['square', '#A78BFA'], ['triangle', '#2DD4BF'], ['diamond', '#FB7185'], ['hexagon', '#E2B857'],
    ['star', '#60A5FA'], ['plus', '#F472B6'], ['ring', '#FDE047'], ['bolt', '#FB923C'],
  ];
  function shapeSVG(kind, color, rot = 0) {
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
    }[kind];
    return `<svg viewBox="0 0 100 100" aria-hidden="true"><g transform="rotate(${rot} 50 50)">${d}</g></svg>`;
  }
  W.shapeSVG = shapeSVG;

  G.memory = function (stage, { difficulty, onFinish }) {
    const T = timers();
    const items = difficulty === 1
      ? [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => ({ k: String(n), html: String(n) }))
      : difficulty === 2
        ? SYMS.map(([s, c]) => ({ k: s, html: shapeSVG(s, c) }))
        : [1, 2, 3, 4, 5, 6].map((n) => ({ k: String(n), html: String(n) })).concat(SYMS.slice(0, 6).map(([s, c]) => ({ k: s, html: shapeSVG(s, c) })));
    const showMs = difficulty === 1 ? 850 : difficulty === 2 ? 760 : 620;
    const MAX = 12;
    let len = 3, lives = 2, seq = [], input = [], phase = 'idle', sumLen = 0, best = 0, correct = 0, total = 0;
    const cols = items.length === 12 ? 4 : 3;

    stage.innerHTML = `
      <div class="g-hud">
        <div><span class="lbl">Sequence</span><b data-len>3</b></div>
        <div><span class="lbl">Lives</span><div class="hearts" data-lives></div></div>
        <div><span class="lbl">Score</span><b data-score>0</b></div>
      </div>
      <div class="mm-display" data-disp><span class="msg">Watch closely…</span></div>
      <div class="mm-slots" data-slots></div>
      <div class="mm-pad" style="--cols:${cols}">${items.map((it, i) => `<button class="mm-key" data-k="${i}" disabled>${it.html}</button>`).join('')}</div>`;
    const $ = (s) => stage.querySelector(s);
    const disp = $('[data-disp]');
    const keys = Array.from(stage.querySelectorAll('.mm-key'));
    const hud = () => {
      $('[data-len]').textContent = len;
      $('[data-score]').textContent = Math.min(1000, sumLen * 14);
      $('[data-lives]').innerHTML = [0, 1].map((i) => `<span class="${i < lives ? '' : 'off'}">${W.icon('heart', 16)}</span>`).join('');
    };
    const slots = () => {
      $('[data-slots]').innerHTML = seq.map((idx, i) => {
        let cls = 'mm-slot', inner = '';
        if (i < input.length) { inner = items[input[i]].html; cls += input[i] === seq[i] ? ' ok' : ' bad'; }
        else if (i === input.length && phase === 'input') cls += ' cur';
        return `<span class="${cls}">${inner}</span>`;
      }).join('');
    };
    const setKeys = (on) => keys.forEach((k) => (k.disabled = !on));

    function play() {
      phase = 'show'; input = []; setKeys(false); hud();
      seq = Array.from({ length: len }, () => Math.floor(Math.random() * items.length));
      for (let i = 1; i < seq.length; i++) if (seq[i] === seq[i - 1] && Math.random() < 0.7) seq[i] = (seq[i] + 1 + Math.floor(Math.random() * (items.length - 1))) % items.length;
      slots();
      disp.className = 'mm-display';
      disp.innerHTML = '<span class="msg">Watch closely…</span>';
      seq.forEach((idx, i) => {
        T.set(() => {
          disp.className = 'mm-display flash';
          disp.innerHTML = items[idx].html;
          const s = stage.querySelectorAll('.mm-slot')[i]; if (s) s.classList.add('shown');
          W.beep(440 + idx * 60, 0.12, 'sine', 0.04);
        }, 700 + i * showMs);
        T.set(() => { disp.className = 'mm-display'; disp.innerHTML = ''; }, 700 + i * showMs + showMs * 0.72);
      });
      T.set(() => {
        phase = 'input'; setKeys(true); slots();
        disp.innerHTML = '<span class="msg">Your turn</span>';
      }, 700 + seq.length * showMs + 150);
    }
    function press(idx) {
      if (phase !== 'input') return;
      const key = keys[idx]; key.classList.add('press'); setTimeout(() => key.classList.remove('press'), 120);
      total++;
      const pos = input.length;
      input.push(idx);
      const ok = idx === seq[pos];
      if (ok) { correct++; W.beep(520 + idx * 50, 0.07, 'sine', 0.035); }
      disp.className = 'mm-display ' + (ok ? 'ok' : 'bad');
      disp.innerHTML = items[idx].html;
      slots();
      if (!ok) {
        phase = 'feedback'; setKeys(false); lives--; hud();
        W.beep(150, 0.25, 'sawtooth', 0.04);
        T.set(() => {
          disp.className = 'mm-display bad';
          disp.innerHTML = `<span class="msg">${lives > 0 ? 'Wrong — one life left' : 'Out of lives'}</span>`;
        }, 450);
        T.set(() => (lives > 0 ? play() : finish()), 1700);
        return;
      }
      if (input.length === seq.length) {
        phase = 'feedback'; setKeys(false);
        sumLen += len; best = len; len++; hud();
        T.set(() => { disp.className = 'mm-display ok'; disp.innerHTML = `<span class="msg">Perfect! ${len > MAX ? '' : 'Length ' + len + ' next'}</span>`; }, 350);
        W.beep(980, 0.1, 'triangle', 0.04);
        T.set(() => (len > MAX ? finish() : play()), 1300);
      }
    }
    function finish() {
      phase = 'over'; setKeys(false);
      const score = Math.min(1000, sumLen * 14);
      onFinish({ score, headline: best ? `Longest sequence: ${best}` : 'No sequence completed', stats: [{ label: 'Longest', value: best || '—' }, { label: 'Accuracy', value: total ? Math.round((correct / total) * 100) + '%' : '—' }, { label: 'Items recalled', value: correct }, { label: 'Mode', value: ['', 'Digits', 'Symbols', 'Mixed'][difficulty] }] });
    }
    keys.forEach((k, i) => k.addEventListener('click', () => press(i)));
    const onKey = (e) => {
      if (difficulty === 2 || phase !== 'input') return;
      const i = items.findIndex((it) => it.k === e.key);
      if (i >= 0) press(i);
    };
    document.addEventListener('keydown', onKey);
    hud();
    T.set(play, 300);
    return { destroy() { T.clear(); document.removeEventListener('keydown', onKey); } };
  };

  /* ======================= MENTAL MATH ======================= */
  G.math = function (stage, { difficulty, onFinish }) {
    const T = timers();
    const DURATION = 60000;
    let correct = 0, wrong = 0, streak = 0, bestStreak = 0, pts = 0, cur = null, qStart = 0, over = false;
    const rts = [];
    const ops = difficulty === 1 ? ['+', '−'] : difficulty === 2 ? ['+', '−', '×'] : ['+', '−', '×', '÷'];
    const gen = () => {
      const op = W.pick(ops); let a, b, ans;
      const R = difficulty === 1 ? 20 : difficulty === 2 ? 60 : 150;
      if (op === '+') { a = W.randInt(2, R); b = W.randInt(2, R); ans = a + b; }
      else if (op === '−') { a = W.randInt(5, R); b = W.randInt(1, a - 1); ans = a - b; }
      else if (op === '×') { a = W.randInt(2, difficulty === 3 ? 19 : 12); b = W.randInt(2, difficulty === 3 ? 15 : 12); ans = a * b; }
      else { b = W.randInt(2, 13); ans = W.randInt(2, 14); a = b * ans; }
      return { a, b, op, ans };
    };
    stage.innerHTML = `
      <div class="timebar" data-tb><i style="width:100%"></i></div>
      <div class="g-hud">
        <div><span class="lbl">Time</span><b data-time>60.0</b></div>
        <div><span class="lbl">Score</span><b data-pts>0</b></div>
        <div><span class="lbl">Correct</span><b data-c>0</b></div>
        <div><span class="lbl">Streak</span><b data-s>0</b></div>
      </div>
      <div class="stage-center" style="gap:6px">
        <div class="mx-problem" data-q></div>
        <input class="mx-input" data-in inputmode="numeric" autocomplete="off" aria-label="Your answer" />
        <div class="mx-feed" data-feed>&nbsp;</div>
        <div class="hint">Correct answers submit automatically · Enter to submit · Esc to skip</div>
      </div>`;
    const $ = (s) => stage.querySelector(s);
    const inp = $('[data-in]');
    const start = performance.now();
    const hud = () => { $('[data-pts]').textContent = Math.max(0, pts); $('[data-c]').textContent = correct; $('[data-s]').textContent = streak; };
    const next = () => {
      cur = gen(); qStart = performance.now();
      $('[data-q]').innerHTML = `${cur.a}<span class="op">${cur.op}</span>${cur.b}`;
      inp.value = ''; inp.className = 'mx-input';
    };
    const feed = (html, cls) => { const f = $('[data-feed]'); f.innerHTML = html; f.className = 'mx-feed ' + cls; };
    function right() {
      correct++; streak++; bestStreak = Math.max(bestStreak, streak);
      rts.push(performance.now() - qStart);
      const gain = 45 + Math.min(streak - 1, 5) * 3;
      pts += gain;
      inp.className = 'mx-input ok';
      feed(`+${gain}${streak >= 3 ? ` · ${streak} streak` : ''}`, 'lime');
      W.beep(900 + Math.min(streak, 8) * 40, 0.06, 'sine', 0.035);
      hud();
      T.set(next, 160);
    }
    function miss(skip) {
      wrong++; streak = 0; pts -= 10;
      inp.className = 'mx-input bad';
      feed(`${skip ? 'Skipped' : 'Wrong'} — answer was ${cur.ans} · −10`, 'red');
      W.beep(170, 0.18, 'sawtooth', 0.035);
      hud();
      T.set(next, 520);
    }
    inp.addEventListener('input', () => {
      inp.value = inp.value.replace(/[^0-9]/g, '');
      if (over || inp.classList.contains('ok') || inp.classList.contains('bad')) return;
      if (inp.value !== '' && Number(inp.value) === cur.ans) right();
    });
    inp.addEventListener('keydown', (e) => {
      if (over || inp.classList.contains('ok') || inp.classList.contains('bad')) return;
      if (e.key === 'Enter' && inp.value !== '') { Number(inp.value) === cur.ans ? right() : miss(false); }
      if (e.key === 'Escape') { e.preventDefault(); miss(true); }
    });
    stage.addEventListener('pointerdown', (e) => { if (e.target !== inp) setTimeout(() => inp.focus(), 0); });
    T.every(() => {
      const left = Math.max(0, DURATION - (performance.now() - start));
      $('[data-time]').textContent = (left / 1000).toFixed(1);
      $('[data-tb] i').style.width = (left / DURATION) * 100 + '%';
      $('[data-tb]').classList.toggle('low', left < 10000);
      if (left <= 0 && !over) finish();
    }, 100);
    function finish() {
      over = true; T.clear(); inp.disabled = true;
      const score = Math.round(W.clamp(pts, 0, 1000));
      const avg = rts.length ? (rts.reduce((a, b) => a + b, 0) / rts.length / 1000).toFixed(2) + 's' : '—';
      const acc = correct + wrong ? Math.round((correct / (correct + wrong)) * 100) + '%' : '—';
      onFinish({ score, headline: `${correct} correct in 60 seconds`, stats: [{ label: 'Correct', value: correct }, { label: 'Accuracy', value: acc }, { label: 'Avg response', value: avg }, { label: 'Best streak', value: bestStreak }] });
    }
    next();
    setTimeout(() => inp.focus(), 50);
    return { destroy() { over = true; T.clear(); } };
  };

  /* ======================= TYPING RACE ======================= */
  const PASSAGES = [
    'Great players are not born in a single match. They are built through thousands of quiet repetitions, small corrections and the patience to keep improving when nobody is watching the scoreboard.',
    'The river bent around the old stone bridge where the town gathered every summer evening. Children raced paper boats while their parents traded stories about storms, harvests and the year the water rose.',
    'A good strategy is simple enough to explain and flexible enough to survive contact with reality. The best competitors adapt in the moment, trusting their preparation while staying ready for surprises.',
    'Morning light spilled across the quiet harbor as the fishing boats returned. Gulls circled overhead, nets were hauled onto the dock, and the market slowly woke to the smell of salt and fresh bread.',
    'Speed means very little without control. Typing quickly is impressive, but typing quickly and accurately is what separates a casual player from someone who can win under real pressure.',
    'Every great city has a rhythm of its own. Trains hum beneath the streets, cafes open their doors before sunrise, and millions of people move together in a pattern nobody ever fully planned.',
    'The mountain trail was steep and narrow, but the view from the summit made every step worthwhile. Clouds drifted below the ridge while the valley stretched out green and gold toward the horizon.',
  ];
  const HARD = [
    'In 1969, roughly 600 million people watched the Moon landing live; today, a single stream can reach 5 million viewers in minutes. Technology changes fast, but curiosity, it seems, is constant.',
    'Quick question: can you type "precision" without looking? Most people average 40 words per minute, while elite typists exceed 120 WPM with near-perfect accuracy (often 98% or higher).',
    'Rule #1: stay calm. Rule #2: read the whole sentence before you start; commas, quotes and numbers like 3.14 or 2,048 are where most competitors lose valuable seconds.',
  ];
  G.typing = function (stage, { difficulty, onFinish }) {
    const T = timers();
    let text = difficulty === 3 ? W.pick(HARD) : W.pick(PASSAGES);
    if (difficulty === 1) text = text.split(' ').slice(0, 20).join(' ').replace(/[,;]$/, '') + '.';
    const LIMIT = 120000;
    let started = 0, keystrokes = 0, errors = 0, over = false, prev = '';
    stage.innerHTML = `
      <div class="g-hud">
        <div><span class="lbl">WPM</span><b data-wpm>0</b></div>
        <div><span class="lbl">Accuracy</span><b data-acc>100%</b></div>
        <div><span class="lbl">Time</span><b data-time>0.0s</b></div>
        <div><span class="lbl">Progress</span><b data-prog>0%</b></div>
      </div>
      <div class="ty-box" data-box>
        <div class="ty-text" data-text>${text.split('').map((ch) => `<span>${ch === ' ' ? ' ' : W.esc(ch)}</span>`).join('')}</div>
        <textarea class="ty-input" data-in autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" aria-label="Type the passage"></textarea>
      </div>
      <div class="progress ty-progress"><i data-bar style="width:0%"></i></div>
      <div class="ty-hint" data-hint>Start typing — the timer begins with your first keystroke.</div>`;
    const $ = (s) => stage.querySelector(s);
    const inp = $('[data-in]'), box = $('[data-box]');
    const spans = Array.from(stage.querySelectorAll('.ty-text span'));
    const focus = () => inp.focus({ preventScroll: true });
    box.addEventListener('click', focus);
    inp.addEventListener('focus', () => box.classList.add('focus'));
    inp.addEventListener('blur', () => { box.classList.remove('focus'); if (!over) $('[data-hint]').textContent = 'Click the passage to keep typing.'; });
    inp.addEventListener('paste', (e) => e.preventDefault());
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });

    const elapsed = () => (started ? performance.now() - started : 0);
    const correctChars = (v) => { let n = 0; for (let i = 0; i < v.length; i++) if (v[i] === text[i]) n++; return n; };
    const wpm = (v) => { const min = elapsed() / 60000; return min > 0.02 ? Math.round(correctChars(v) / 5 / min) : 0; };
    const render = (v) => {
      for (let i = 0; i < spans.length; i++) {
        const s = spans[i];
        s.className = i < v.length ? (v[i] === text[i] ? 'ok' : 'bad') : i === v.length ? 'cur' : '';
      }
      $('[data-prog]').textContent = Math.round((v.length / text.length) * 100) + '%';
      $('[data-bar]').style.width = (v.length / text.length) * 100 + '%';
      $('[data-acc]').textContent = keystrokes ? Math.round(((keystrokes - errors) / keystrokes) * 100) + '%' : '100%';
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
      if (!started || over) return;
      $('[data-time]').textContent = (elapsed() / 1000).toFixed(1) + 's';
      $('[data-wpm]').textContent = wpm(inp.value);
      if (elapsed() >= LIMIT) finish();
    }, 100);
    function finish() {
      over = true; T.clear(); inp.disabled = true;
      const v = inp.value;
      const w = wpm(v);
      const acc = keystrokes ? (keystrokes - errors) / keystrokes : 0;
      const score = Math.round(W.clamp(w * acc * acc * 9.5, 0, 1000));
      onFinish({ score, headline: `${w} WPM at ${Math.round(acc * 100)}% accuracy`, stats: [{ label: 'Speed', value: w + ' WPM' }, { label: 'Accuracy', value: Math.round(acc * 100) + '%' }, { label: 'Time', value: (elapsed() / 1000).toFixed(1) + 's' }, { label: 'Errors', value: errors }] });
    }
    render('');
    setTimeout(focus, 50);
    return { destroy() { over = true; T.clear(); } };
  };

  /* ======================= PATTERN RECOGNITION ======================= */
  const PCOL = ['#B6F34A', '#A78BFA', '#2DD4BF', '#FB7185', '#E2B857'];
  const PSHAPES = ['circle', 'square', 'triangle', 'diamond', 'hexagon'];
  const dotsSVG = (n, color = '#B6F34A') => {
    const cols = n <= 4 ? 2 : n <= 9 ? 3 : 4, rows = Math.ceil(n / cols), gap = 100 / (Math.max(cols, rows) + 1);
    let s = '';
    for (let i = 0; i < n; i++) { const c = i % cols, r = Math.floor(i / cols); s += `<circle cx="${50 + (c - (cols - 1) / 2) * gap}" cy="${50 + (r - (rows - 1) / 2) * gap}" r="${Math.min(9, gap / 2.6)}" fill="${color}"/>`; }
    return `<svg viewBox="0 0 100 100" aria-hidden="true">${s}</svg>`;
  };
  function uniqueOpts(correct, makeDistractor, keyOf) {
    const opts = [correct], keys = new Set([keyOf(correct)]);
    let guard = 0;
    while (opts.length < 4 && guard++ < 200) { const d = makeDistractor(); const k = keyOf(d); if (!keys.has(k)) { keys.add(k); opts.push(d); } }
    return W.shuffle(opts);
  }
  function numericPuzzle(d) {
    const types = d === 1 ? ['arith', 'arith', 'count'] : d === 2 ? ['arith', 'geo', 'alt', 'growing'] : ['geo', 'alt', 'growing', 'squares', 'fib'];
    const t = W.pick(types);
    let seq = [];
    if (t === 'arith' || t === 'count') { const a = W.randInt(1, 20), s = W.randInt(2, d === 1 ? 5 : 12) * (Math.random() < 0.2 && d > 1 ? -1 : 1); const a0 = s < 0 ? a + 60 : a; for (let i = 0; i < 6; i++) seq.push(a0 + s * i); }
    if (t === 'geo') { const a = W.randInt(1, 4), r = W.pick([2, 3]); for (let i = 0; i < 6; i++) seq.push(a * r ** i); }
    if (t === 'alt') { const a = W.randInt(2, 15), x = W.randInt(2, 9), y = W.randInt(1, 6) * (Math.random() < 0.5 ? -1 : 1); seq = [a]; for (let i = 1; i < 6; i++) seq.push(seq[i - 1] + (i % 2 ? x : y)); }
    if (t === 'growing') { const a = W.randInt(1, 10), s0 = W.randInt(1, 3); seq = [a]; for (let i = 1; i < 6; i++) seq.push(seq[i - 1] + s0 + (i - 1)); }
    if (t === 'squares') { const o = W.randInt(1, 5); for (let i = 0; i < 6; i++) seq.push((i + o) ** 2); }
    if (t === 'fib') { const a = W.randInt(1, 4), b = W.randInt(a, a + 4); seq = [a, b]; for (let i = 2; i < 6; i++) seq.push(seq[i - 1] + seq[i - 2]); }
    const ans = seq[5];
    const opts = uniqueOpts(ans, () => ans + W.pick([-1, 1]) * W.randInt(1, Math.max(3, Math.round(Math.abs(ans) * 0.25))), (x) => String(x));
    return { prompt: 'Which number comes next?', tiles: seq.slice(0, 5).map(String), opts: opts.map(String), correct: opts.indexOf(ans), kind: 'text' };
  }
  function shapePuzzle(d) {
    const sp = d === 1 ? 2 : W.pick([2, 3]), cp = d === 3 ? W.pick([2, 3]) : d === 1 ? 1 : 2;
    const shapes = W.shuffle(PSHAPES).slice(0, sp), cols = W.shuffle(PCOL).slice(0, cp);
    const off = W.randInt(0, 5);
    const at = (i) => ({ s: shapes[(i + off) % sp], c: cols[(i + off) % cp] });
    const seq = [0, 1, 2, 3, 4].map(at), ans = at(5);
    const opts = uniqueOpts(ans, () => ({ s: Math.random() < 0.6 ? W.pick(shapes.concat(W.pick(PSHAPES))) : ans.s, c: Math.random() < 0.6 ? W.pick(cols.concat(W.pick(PCOL))) : ans.c }), (o) => o.s + o.c);
    const r = (o) => shapeSVG(o.s, o.c);
    return { prompt: 'Which shape continues the pattern?', tiles: seq.map(r), opts: opts.map(r), correct: opts.findIndex((o) => o.s === ans.s && o.c === ans.c) };
  }
  function rotationPuzzle(d) {
    const step = d === 1 ? 90 : W.pick([45, 90, 135]), base = W.pick([0, 45, 90]);
    const color = W.pick(PCOL);
    const seq = [0, 1, 2, 3, 4].map((i) => (base + step * i) % 360), ans = (base + step * 5) % 360;
    const opts = uniqueOpts(ans, () => W.pick([0, 45, 90, 135, 180, 225, 270, 315]), (x) => String(x));
    const r = (deg) => shapeSVG('arrow', color, deg);
    return { prompt: 'How will the arrow be rotated next?', tiles: seq.map(r), opts: opts.map(r), correct: opts.indexOf(ans) };
  }
  function countPuzzle(d) {
    const s = d === 1 ? 1 : W.pick([1, 2]), a = W.randInt(1, 3);
    const color = W.pick(PCOL);
    const seq = [0, 1, 2, 3, 4].map((i) => a + s * i), ans = a + s * 5;
    if (ans > 16) return numericPuzzle(d);
    const opts = uniqueOpts(ans, () => W.clamp(ans + W.pick([-2, -1, 1, 2, 3]), 1, 16), String);
    return { prompt: 'How many dots come next?', tiles: seq.map((n) => dotsSVG(n, color)), opts: opts.map((n) => dotsSVG(n, color)), correct: opts.indexOf(ans) };
  }
  G.pattern = function (stage, { difficulty, onFinish }) {
    const T = timers();
    const ROUNDS = 10;
    const gens = [numericPuzzle, shapePuzzle, rotationPuzzle, countPuzzle];
    let round = 0, correct = 0, locked = false, cur;
    const start = performance.now();
    stage.innerHTML = `
      <div class="g-hud">
        <div><span class="lbl">Puzzle</span><b data-r>1/${ROUNDS}</b></div>
        <div><span class="lbl">Correct</span><b data-c>0</b></div>
        <div><span class="lbl">Time</span><b data-t>0s</b></div>
      </div>
      <div class="progress" style="margin-bottom:22px"><i data-bar style="width:0%"></i></div>
      <div class="pt-prompt" data-p></div>
      <div class="pt-seq" data-seq></div>
      <div class="pt-opts" data-opts></div>`;
    const $ = (s) => stage.querySelector(s);
    const order = W.shuffle([0, 0, 0, 1, 1, 1, 2, 2, 3, 3]);
    function show() {
      locked = false;
      cur = gens[order[round]](difficulty);
      $('[data-r]').textContent = `${round + 1}/${ROUNDS}`;
      $('[data-p]').textContent = cur.prompt;
      $('[data-seq]').innerHTML = cur.tiles.map((t, i) => `<div class="pt-tile" style="animation-delay:${i * 60}ms">${t}</div>`).join('') + `<div class="pt-tile q" style="animation-delay:300ms">?</div>`;
      $('[data-opts]').innerHTML = cur.opts.map((o, i) => `<button class="pt-opt" data-o="${i}"><span class="k">${i + 1}</span>${o}</button>`).join('');
      stage.querySelectorAll('.pt-opt').forEach((b) => b.addEventListener('click', () => choose(+b.dataset.o)));
    }
    function choose(i) {
      if (locked) return;
      locked = true;
      const btns = stage.querySelectorAll('.pt-opt');
      btns.forEach((b) => (b.disabled = true));
      const ok = i === cur.correct;
      if (ok) { correct++; W.beep(980, 0.08, 'triangle', 0.04); } else W.beep(170, 0.2, 'sawtooth', 0.035);
      btns[cur.correct].classList.add('ok');
      if (!ok) btns[i].classList.add('bad');
      $('[data-c]').textContent = correct;
      round++;
      $('[data-bar]').style.width = (round / ROUNDS) * 100 + '%';
      T.set(() => (round >= ROUNDS ? finish() : show()), ok ? 650 : 1100);
    }
    const onKey = (e) => { const n = Number(e.key); if (n >= 1 && n <= 4) choose(n - 1); };
    document.addEventListener('keydown', onKey);
    T.every(() => { $('[data-t]').textContent = Math.floor((performance.now() - start) / 1000) + 's'; }, 250);
    function finish() {
      T.clear();
      const secs = (performance.now() - start) / 1000;
      const bonus = Math.round(200 * Math.max(0, 1 - secs / 110) * (correct / ROUNDS));
      const score = Math.min(1000, correct * 80 + bonus);
      onFinish({ score, headline: `${correct}/${ROUNDS} solved in ${secs.toFixed(1)}s`, stats: [{ label: 'Solved', value: `${correct}/${ROUNDS}` }, { label: 'Accuracy', value: Math.round((correct / ROUNDS) * 100) + '%' }, { label: 'Time', value: secs.toFixed(1) + 's' }, { label: 'Time bonus', value: '+' + bonus }] });
    }
    show();
    return { destroy() { T.clear(); document.removeEventListener('keydown', onKey); } };
  };
})(window.W);
