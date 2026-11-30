/* WAGER — catalog data, simulated players, challenges and tournaments */
(function (W) {
  const DAY = 864e5, HOUR = 36e5;

  W.CATS = {
    Reflex: { color: '#B6F34A', icon: 'zap', blurb: 'Speed & reaction' },
    Memory: { color: '#A78BFA', icon: 'brain', blurb: 'Recall under pressure' },
    Mathematics: { color: '#2DD4BF', icon: 'calculator', blurb: 'Rapid calculation' },
    Strategy: { color: '#E2B857', icon: 'crown', blurb: 'Logic & foresight' },
    Knowledge: { color: '#60A5FA', icon: 'globe', blurb: 'What you know' },
    Precision: { color: '#FB7185', icon: 'target', blurb: 'Accuracy & control' },
    Logic: { color: '#FB923C', icon: 'puzzle', blurb: 'Reasoning under time' },
  };

  const added = (daysAgo) => Date.now() - daysAgo * DAY;

  W.GAMES = [
    {
      id: 'reaction', name: 'Reaction Test', cat: 'Reflex', icon: 'zap', difficulty: 1, added: added(210), playable: true, featured: true, duration: '~1 min',
      desc: 'Colors, shapes and decoys change every round. Hit only the right signal — every millisecond counts.',
      rules: ['Each run is Classic (green), Color hunt or Shape hunt — the target is shown before every round.', 'Decoys flash first. Hitting a decoy or hitting early is a false start (+500 ms).', 'Five rounds; your average reaction time decides the score.', 'Higher levels add more decoys that flash faster.'],
    },
    {
      id: 'memory', name: 'Memory Master', cat: 'Memory', icon: 'brain', difficulty: 2, added: added(180), playable: true, featured: true, duration: '~2 min',
      desc: 'Digits, letters, colors, symbols or a spatial grid — memorize the sequence and repeat it.',
      rules: ['Every run deals a different board — digits, letters, colors, symbols or a lit-up grid — with a shuffled layout.', 'Watch the sequence, then reproduce it. Each success grows it by one.', 'You have two lives — a mistake costs one.', 'Higher levels play faster and use bigger boards.'],
    },
    {
      id: 'math', name: 'Mental Math', cat: 'Mathematics', icon: 'calculator', difficulty: 2, added: added(160), playable: true, featured: true, duration: '60 sec',
      desc: 'Arithmetic, percentages, fractions, powers, roots and missing numbers that ramp up as you go.',
      rules: ['Answer as many as you can in 60 seconds. Problems are generated fresh for every run.', 'Difficulty steps up every ten problems — harder problems are worth more points.', 'Correct answers submit instantly. Enter submits a wrong answer, Esc skips (−10).', 'Streaks of correct answers earn bonus points.'],
    },
    {
      id: 'typing', name: 'Typing Race', cat: 'Precision', icon: 'keyboard', difficulty: 2, added: added(140), playable: true, featured: true, duration: '~1 min',
      desc: 'Fresh sentences, passages, stories or word drills every race. Speed and accuracy both count.',
      rules: ['Every race is new text: sentences, passages, generated stories or word drills.', 'Mistyped characters are marked red — backspace to fix them.', 'Score is words per minute weighted by accuracy.', 'Higher levels add punctuation, numbers and longer texts. Two-minute limit.'],
    },
    {
      id: 'pattern', name: 'Pattern Recognition', cat: 'Strategy', icon: 'shapes', difficulty: 3, added: added(95), playable: true, featured: true, duration: '~2 min',
      desc: 'Number, letter, shape, color, size and odd-one-out puzzles across ten rounds.',
      rules: ['Ten puzzles from a dozen families: numbers, letters, shapes, colors, rotations, sizes, counts and odd-one-out.', 'Pick what continues the pattern — or what doesn’t belong (keys 1–4 work too).', 'Puzzles get harder through the run; faster runs earn a time bonus.', 'Puzzles you’ve already been shown are held back.'],
    },
    {
      id: 'logic', name: 'Logic Puzzles', cat: 'Logic', icon: 'puzzle', difficulty: 3, added: added(1), playable: true, featured: true, duration: '~3 min',
      desc: 'Orderings, syllogisms, codes, clocks, directions and word problems. Ten fresh puzzles every run.',
      rules: ['Ten puzzles drawn from eleven families, generated fresh every run.', 'Each puzzle has its own server-timed clock (20–35 s). Faster correct answers score more.', 'Keys 1–4 pick an answer. Running out of time counts as a miss.', 'Puzzles get harder through the run and as your rating climbs.'],
    },
    {
      id: 'trivia', name: 'Knowledge Quiz', cat: 'Knowledge', icon: 'bulb', difficulty: 2, added: added(1), playable: true, featured: true, duration: '~3 min',
      desc: 'Twelve questions across science, space, history, geography, arts, sport, technology and more.',
      rules: ['Twelve questions, 15 seconds each. Faster correct answers score more.', 'Questions you’ve already seen are held back, so every quiz feels new.', 'At most three questions from any one category per quiz.', 'Keys 1–4 pick an answer.'],
    },
    {
      id: 'chess', name: 'Chess', cat: 'Strategy', icon: 'crown', difficulty: 3, added: added(30), playable: false, featured: true, duration: '3+2 blitz',
      desc: 'Classic blitz chess with ranked matchmaking. Outthink your opponent move by move.',
      rules: [],
    },
    {
      id: 'geography', name: 'Geography Challenge', cat: 'Knowledge', icon: 'globe', difficulty: 2, added: added(12), playable: false, featured: true, duration: '~3 min',
      desc: 'Flags, capitals and borders. Prove you know the world better than your rival.',
      rules: [],
    },
    {
      id: 'precision', name: 'Precision Challenge', cat: 'Precision', icon: 'target', difficulty: 3, added: added(6), playable: false, featured: true, duration: '~1 min',
      desc: 'Hit shrinking targets with pixel-perfect accuracy. Misses cost you dearly.',
      rules: [],
    },
    {
      id: 'colorrush', name: 'Color Rush', cat: 'Reflex', icon: 'palette', difficulty: 2, added: added(3), playable: false, duration: '45 sec',
      desc: 'Does the word match its color? Decide in a split second before the timer runs out.',
      rules: [],
    },
    {
      id: 'wordhunt', name: 'Word Hunt', cat: 'Knowledge', icon: 'type', difficulty: 2, added: added(20), playable: false, duration: '90 sec',
      desc: 'Find as many words as you can in a grid of letters before your opponent does.',
      rules: [],
    },
    {
      id: 'sudoku', name: 'Sudoku Sprint', cat: 'Mathematics', icon: 'grid3', difficulty: 3, added: added(45), playable: false, duration: '~5 min',
      desc: 'Head-to-head mini sudoku. Same puzzle, same start — first clean grid wins.',
      rules: [],
    },
    {
      id: 'cardflip', name: 'Card Flip', cat: 'Memory', icon: 'cards', difficulty: 1, added: added(9), playable: false, duration: '~1 min',
      desc: 'Flip, remember, match. Clear the board in fewer moves than your rival.',
      rules: [],
    },
  ];
  W.game = (id) => W.GAMES.find((g) => g.id === id);
  W.PLAYABLE = W.GAMES.filter((g) => g.playable);

  /* ---------- Procedural game art ---------- */
  const F = 'font-family="Space Grotesk, Inter, sans-serif" font-weight="700"';
  const MOTIFS = {
    reaction: (c) => `<g transform="translate(200 120)">${[112, 86, 60].map((r, i) => `<circle r="${r}" fill="none" stroke="${c}" stroke-opacity="${0.1 + i * 0.13}" stroke-width="${1.5 + i}"/>`).join('')}<circle r="38" fill="${c}"/><path d="M5 -25 L-15 4 H-1 L-5 25 L15 -6 H1 Z" fill="#101110"/></g><text x="26" y="222" ${F} font-size="24" fill="#fff" fill-opacity=".92">187<tspan fill="${c}" font-size="14"> ms</tspan></text><text x="374" y="222" text-anchor="end" ${F} font-size="12" fill="#fff" fill-opacity=".35" letter-spacing="2">ROUND 3/5</text>`,
    memory: (c) => {
      const lit = { 1: '7', 7: '3', 8: '9', 13: '1' }; let s = '';
      for (let r = 0; r < 3; r++) for (let k = 0; k < 5; k++) {
        const i = r * 5 + k, x = 78 + k * 50, y = 48 + r * 52, on = lit[i];
        s += `<rect x="${x}" y="${y}" width="44" height="44" rx="10" fill="${on ? c : '#fff'}" fill-opacity="${on ? 1 : 0.05}" stroke="#fff" stroke-opacity="${on ? 0 : 0.08}"/>`;
        if (on) s += `<text x="${x + 22}" y="${y + 30}" text-anchor="middle" ${F} font-size="22" fill="#101110">${on}</text>`;
      }
      return s;
    },
    math: (c) => `${[['+', 54, 62, 34], ['÷', 342, 66, 30], ['−', 66, 206, 34], ['=', 338, 204, 30], ['×', 300, 40, 18], ['%', 110, 120, 18]].map(([t, x, y, s]) => `<text x="${x}" y="${y}" ${F} font-size="${s}" fill="${c}" fill-opacity=".3" text-anchor="middle">${t}</text>`).join('')}<text x="200" y="128" text-anchor="middle" ${F} font-size="60" fill="#fff">12<tspan fill="${c}"> × </tspan>7</text><rect x="148" y="150" width="104" height="42" rx="12" fill="${c}" fill-opacity=".14" stroke="${c}" stroke-opacity=".55"/><text x="200" y="179" text-anchor="middle" ${F} font-size="22" fill="${c}">84</text>`,
    typing: (c) => {
      let s = `<text x="62" y="72" font-family="Consolas, monospace" font-size="20" fill="#fff" fill-opacity=".3">the quick brown fox</text><text x="62" y="72" font-family="Consolas, monospace" font-size="20" fill="${c}">the quick b</text><rect x="183" y="54" width="2" height="24" fill="${c}"/>`;
      const rows = [10, 9, 7];
      rows.forEach((n, ri) => {
        const w = 26, g = 6, total = n * w + (n - 1) * g, x0 = 200 - total / 2 + ri * 6;
        for (let k = 0; k < n; k++) {
          const hl = ri === 1 && k === 4;
          s += `<rect x="${x0 + k * (w + g)}" y="${110 + ri * 34}" width="${w}" height="${w}" rx="6" fill="${hl ? c : '#fff'}" fill-opacity="${hl ? 1 : 0.06}" stroke="#fff" stroke-opacity="${hl ? 0 : 0.1}"/>`;
        }
      });
      return s + `<rect x="130" y="212" width="140" height="22" rx="6" fill="#fff" fill-opacity=".06" stroke="#fff" stroke-opacity=".1"/>`;
    },
    pattern: (c) => {
      const items = ['c', 's', 't', 'c', 's'];
      const shape = (k, x, op) => k === 'c' ? `<circle cx="${x}" cy="125" r="19" fill="${c}" fill-opacity="${op}"/>` : k === 's' ? `<rect x="${x - 18}" y="107" width="36" height="36" rx="6" fill="#fff" fill-opacity="${op * 0.9}"/>` : `<path d="M${x} 105 L${x + 21} 143 H${x - 21}Z" fill="${c}" fill-opacity="${op}"/>`;
      return items.map((k, i) => shape(k, 52 + i * 60, 0.45 + i * 0.12)).join('') + `<rect x="330" y="103" width="44" height="44" rx="10" fill="none" stroke="${c}" stroke-width="2" stroke-dasharray="5 5"/><text x="352" y="135" text-anchor="middle" ${F} font-size="24" fill="${c}">?</text>`;
    },
    logic: (c) => {
      const nodes = [[120, 80, 'A'], [200, 60, 'B'], [280, 84, 'C'], [160, 170, '?'], [250, 176, 'D']];
      const links = [[0, 1], [1, 2], [0, 3], [1, 3], [2, 4], [3, 4]];
      return links.map(([a, b]) => `<path d="M${nodes[a][0]} ${nodes[a][1]}L${nodes[b][0]} ${nodes[b][1]}" stroke="${c}" stroke-opacity=".35" stroke-width="2"/>`).join('') +
        nodes.map(([x, y, t]) => `<circle cx="${x}" cy="${y}" r="24" fill="${t === '?' ? c : '#fff'}" fill-opacity="${t === '?' ? 1 : 0.07}" stroke="${c}" stroke-opacity="${t === '?' ? 0 : 0.5}"/><text x="${x}" y="${y + 8}" text-anchor="middle" ${F} font-size="20" fill="${t === '?' ? '#101110' : '#fff'}">${t}</text>`).join('');
    },
    trivia: (c) => [['Science', 52, 0.9], ['History', 106, 0.45], ['Space', 160, 0.25]].map(([t, y, op], i) =>
      `<rect x="${96 + i * 8}" y="${y}" width="208" height="42" rx="12" fill="${i === 0 ? c : '#fff'}" fill-opacity="${i === 0 ? 0.95 : 0.06}" stroke="#fff" stroke-opacity=".1"/><text x="${118 + i * 8}" y="${y + 27}" ${F} font-size="15" fill="${i === 0 ? '#101110' : '#fff'}" fill-opacity="${i === 0 ? 1 : op + 0.3}">${i + 1}  ${t}</text>`).join('') +
      `<text x="336" y="214" text-anchor="middle" ${F} font-size="64" fill="${c}" fill-opacity=".85">?</text>`,
    chess: (c) => {
      let s = '';
      for (let r = 0; r < 5; r++) for (let k = 0; k < 9; k++) s += `<rect x="${65 + k * 30}" y="${50 + r * 30}" width="30" height="30" fill="#fff" fill-opacity="${(r + k) % 2 ? 0.02 : 0.07}"/>`;
      return s + `<g transform="translate(140 52) scale(5)"><path d="M3 7.5 7.5 11 12 4l4.5 7L21 7.5 19 19H5z" fill="${c}"/><path d="M5 21.5h14" stroke="${c}" stroke-width="1.6" stroke-linecap="round"/></g>`;
    },
    geography: (c) => `<g transform="translate(200 125)" fill="none" stroke="${c}"><circle r="88" stroke-opacity=".7" stroke-width="2"/><ellipse rx="88" ry="30" stroke-opacity=".3"/><ellipse rx="88" ry="62" stroke-opacity=".18"/><ellipse rx="34" ry="88" stroke-opacity=".3"/><ellipse rx="66" ry="88" stroke-opacity=".18"/><path d="M-88 0H88M0-88V88" stroke-opacity=".3"/></g>${[[160, 92], [244, 140], [212, 70]].map(([x, y]) => `<g transform="translate(${x} ${y})"><path d="M0 0c-8-10-12-15-12-21a12 12 0 0 1 24 0c0 6-4 11-12 21z" fill="${c}"/><circle cy="-21" r="4" fill="#101110"/></g>`).join('')}`,
    precision: (c) => `<g transform="translate(200 125)" fill="none" stroke="${c}"><circle r="84" stroke-opacity=".25"/><circle r="56" stroke-opacity=".45"/><circle r="28" stroke-opacity=".8" stroke-width="2"/><path d="M-104 0h40M64 0h40M0-104v40M0 64v40" stroke-width="2" stroke-opacity=".7"/></g><circle cx="200" cy="125" r="6" fill="${c}"/>${[[214, 112], [190, 138], [226, 134]].map(([x, y]) => `<path d="M${x - 5} ${y - 5}l10 10M${x + 5} ${y - 5}l-10 10" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-opacity=".8"/>`).join('')}`,
    colorrush: (c) => `<g style="mix-blend-mode:screen"><circle cx="165" cy="110" r="62" fill="${c}" fill-opacity=".55"/><circle cx="235" cy="110" r="62" fill="#A78BFA" fill-opacity=".5"/><circle cx="200" cy="165" r="62" fill="#2DD4BF" fill-opacity=".45"/></g><text x="200" y="135" text-anchor="middle" ${F} font-size="34" fill="#101110" letter-spacing="2">BLUE</text>`,
    wordhunt: (c) => {
      const L = 'WAGERSKILPLAYRUSHMINDTOPS'; let s = '';
      for (let r = 0; r < 4; r++) for (let k = 0; k < 6; k++) {
        const i = r * 6 + k, on = r === 1 && k < 5, x = 95 + k * 36, y = 52 + r * 38;
        s += `<rect x="${x}" y="${y}" width="32" height="32" rx="8" fill="${on ? c : '#fff'}" fill-opacity="${on ? 0.9 : 0.05}"/><text x="${x + 16}" y="${y + 22}" text-anchor="middle" ${F} font-size="16" fill="${on ? '#101110' : '#fff'}" fill-opacity="${on ? 1 : 0.55}">${L[i % L.length]}</text>`;
      }
      return s;
    },
    sudoku: (c) => {
      const n = ['5', '', '8', '', '1', '', '7', '', '3']; let s = `<rect x="128" y="53" width="144" height="144" rx="12" fill="none" stroke="${c}" stroke-opacity=".6" stroke-width="2"/>`;
      for (let i = 1; i < 3; i++) s += `<path d="M${128 + i * 48} 53v144M128 ${53 + i * 48}h144" stroke="${c}" stroke-opacity=".3"/>`;
      n.forEach((t, i) => { if (t) s += `<text x="${152 + (i % 3) * 48}" y="${86 + Math.floor(i / 3) * 48}" text-anchor="middle" ${F} font-size="24" fill="${i === 4 ? c : '#fff'}">${t}</text>`; });
      return s;
    },
    cardflip: (c) => [[-16, 150, 0.08, ''], [0, 200, 1, '★'], [16, 250, 0.08, '']].map(([rot, x, op, t]) => `<g transform="translate(${x} 128) rotate(${rot})"><rect x="-38" y="-54" width="76" height="108" rx="12" fill="${op === 1 ? c : '#fff'}" fill-opacity="${op}" stroke="#fff" stroke-opacity=".14"/>${t ? `<text y="14" text-anchor="middle" font-size="40" fill="#101110">${t}</text>` : ''}</g>`).join(''),
  };

  W.art = (g, opts = {}) => {
    const c = W.CATS[g.cat].color, id = 'a' + g.id + (opts.key || '');
    return `<svg viewBox="0 0 400 250" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs><radialGradient id="${id}g" cx="72%" cy="22%" r="85%"><stop offset="0" stop-color="${c}" stop-opacity=".34"/><stop offset=".55" stop-color="${c}" stop-opacity=".05"/><stop offset="1" stop-color="#0c0d0c" stop-opacity="0"/></radialGradient><pattern id="${id}p" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#fff" stroke-opacity=".035"/></pattern></defs><rect width="400" height="250" fill="#141614"/><rect width="400" height="250" fill="url(#${id}p)"/><rect width="400" height="250" fill="url(#${id}g)"/>${(MOTIFS[g.id] || (() => ''))(c)}</svg>`;
  };

  /* Formats a game id from the server into catalog metadata */
  W.gameName = (id) => (W.game(id) || { name: id }).name;
})(window.W);
