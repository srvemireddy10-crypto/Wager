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
  };

  const added = (daysAgo) => Date.now() - daysAgo * DAY;

  W.GAMES = [
    {
      id: 'reaction', name: 'Reaction Test', cat: 'Reflex', icon: 'zap', difficulty: 1, players: 4821, popularity: 98, added: added(210), playable: true, featured: true, duration: '~1 min',
      desc: 'Wait for the signal, then strike. Five rounds where every millisecond counts.',
      rules: ['The panel turns green after a random delay — click or press Space instantly.', 'Five rounds; your average reaction time decides the score.', 'Clicking early is a false start and adds a 500 ms penalty.', 'Hard mode adds yellow decoy signals. Don’t fall for them.'],
    },
    {
      id: 'memory', name: 'Memory Master', cat: 'Memory', icon: 'brain', difficulty: 2, players: 3210, popularity: 86, added: added(180), playable: true, featured: true, duration: '~2 min',
      desc: 'Memorize growing sequences of numbers and symbols, then reproduce them flawlessly.',
      rules: ['Watch the sequence play, then reproduce it using the keypad.', 'Every correct sequence grows by one item.', 'You have two lives — a mistake costs one.', 'Easy: digits · Medium: symbols · Hard: mixed, faster playback.'],
    },
    {
      id: 'math', name: 'Mental Math', cat: 'Mathematics', icon: 'calculator', difficulty: 2, players: 3954, popularity: 91, added: added(160), playable: true, featured: true, duration: '60 sec',
      desc: 'Solve rapid-fire arithmetic against a 60-second clock. Streaks multiply your score.',
      rules: ['Answer as many questions as possible in 60 seconds.', 'Correct answers are accepted instantly — no need to press Enter.', 'Press Enter to submit a wrong answer or skip with Esc (−10).', 'Streaks of correct answers earn bonus points.'],
    },
    {
      id: 'typing', name: 'Typing Race', cat: 'Precision', icon: 'keyboard', difficulty: 2, players: 2876, popularity: 84, added: added(140), playable: true, featured: true, duration: '~1 min',
      desc: 'Type the passage as fast and as accurately as you can. Speed and accuracy both count.',
      rules: ['The timer starts on your first keystroke.', 'Mistyped characters are marked red — backspace to fix them.', 'Score is based on words per minute weighted by accuracy.', 'Two-minute limit per passage.'],
    },
    {
      id: 'pattern', name: 'Pattern Recognition', cat: 'Strategy', icon: 'shapes', difficulty: 3, players: 2140, popularity: 79, added: added(95), playable: true, featured: true, duration: '~2 min',
      desc: 'Spot the rule behind visual and numeric sequences and pick what comes next.',
      rules: ['Ten puzzles: numbers, shapes, colors, rotations and counts.', 'Pick the element that continues the sequence (keys 1–4 work too).', 'Each correct answer scores; faster runs earn a time bonus.', 'Difficulty changes the complexity of the rules.'],
    },
    {
      id: 'chess', name: 'Chess', cat: 'Strategy', icon: 'crown', difficulty: 3, players: 5412, popularity: 95, added: added(30), playable: false, featured: true, duration: '3+2 blitz',
      desc: 'Classic blitz chess with ranked matchmaking. Outthink your opponent move by move.',
      rules: [],
    },
    {
      id: 'geography', name: 'Geography Challenge', cat: 'Knowledge', icon: 'globe', difficulty: 2, players: 1980, popularity: 72, added: added(12), playable: false, featured: true, duration: '~3 min',
      desc: 'Flags, capitals and borders. Prove you know the world better than your rival.',
      rules: [],
    },
    {
      id: 'precision', name: 'Precision Challenge', cat: 'Precision', icon: 'target', difficulty: 3, players: 2310, popularity: 77, added: added(6), playable: false, featured: true, duration: '~1 min',
      desc: 'Hit shrinking targets with pixel-perfect accuracy. Misses cost you dearly.',
      rules: [],
    },
    {
      id: 'colorrush', name: 'Color Rush', cat: 'Reflex', icon: 'palette', difficulty: 2, players: 1240, popularity: 64, added: added(3), playable: false, duration: '45 sec',
      desc: 'Does the word match its color? Decide in a split second before the timer runs out.',
      rules: [],
    },
    {
      id: 'wordhunt', name: 'Word Hunt', cat: 'Knowledge', icon: 'type', difficulty: 2, players: 1530, popularity: 68, added: added(20), playable: false, duration: '90 sec',
      desc: 'Find as many words as you can in a grid of letters before your opponent does.',
      rules: [],
    },
    {
      id: 'sudoku', name: 'Sudoku Sprint', cat: 'Mathematics', icon: 'grid3', difficulty: 3, players: 1820, popularity: 70, added: added(45), playable: false, duration: '~5 min',
      desc: 'Head-to-head mini sudoku. Same puzzle, same start — first clean grid wins.',
      rules: [],
    },
    {
      id: 'cardflip', name: 'Card Flip', cat: 'Memory', icon: 'cards', difficulty: 1, players: 1105, popularity: 61, added: added(9), playable: false, duration: '~1 min',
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

  /* ---------- Simulated players ---------- */
  const NAMES = ['NeonViper', 'Kairo', 'QuietStorm', 'ByteKnight', 'MsVelocity', 'Lumen', 'RookAndRoll', 'SyntaxSamurai', 'Orbit', 'PixelMonk', 'ZeroLag', 'Vantage', 'Mirage', 'Astra', 'Hexa', 'Tempo', 'NovaRay', 'IronSight', 'Cipher', 'Glitch', 'Drift', 'EchoFox', 'Falcon', 'Halcyon', 'Jinx', 'Kestrel', 'Lynx', 'Maverick', 'Nimbus', 'Onyx', 'Prism', 'Quasar', 'Raven', 'Sable', 'Talon', 'Umbra', 'Vex', 'Wraith', 'Xeno', 'Yuki', 'Zephyr', 'Blitz', 'Comet', 'Dashiell', 'Ember', 'Flux', 'Grit', 'Havoc', 'Ionic', 'JadeWolf', 'Kobalt', 'Lotus', 'Mosaic', 'Nyx', 'Opal', 'Pulsar', 'Quill', 'Rogue', 'Solace', 'Tundra'];
  const CC = ['US', 'GB', 'DE', 'BR', 'JP', 'KR', 'CA', 'FR', 'SE', 'IN', 'AU', 'MX', 'NL', 'PL', 'ES', 'TR', 'PH', 'NG', 'AR', 'NO'];
  const r = W.rng(20261124);
  W.PLAYERS = NAMES.map((name, i) => {
    const rating = Math.round(2680 - i * 16 - r() * 20);
    const matches = 240 + Math.floor(r() * 2600);
    const wr = W.clamp(0.46 + (rating - 1300) / 4200 + r() * 0.05, 0.4, 0.82);
    return {
      id: 'p' + i, name, rating, matches, wins: Math.round(matches * wr),
      country: CC[Math.floor(r() * CC.length)], hue: Math.floor(r() * 360),
      level: 18 + Math.floor(r() * 64), streak: Math.floor(r() * 11),
      earnings: Math.round((rating - 1150) * 52 * (0.6 + r() * 0.8)),
      fav: W.PLAYABLE[Math.floor(r() * 5)].id,
    };
  });
  W.player = (id) => W.PLAYERS.find((p) => p.id === id);

  /* Expected score for a given rating in any game (0–1000 scale) */
  W.skillScore = (rating, rnd = Math.random) => {
    const f = 0.55 + (rating - 1000) / 2500;
    return Math.round(W.clamp(720 * f * (0.86 + rnd() * 0.26), 120, 990));
  };
  W.playerBest = (p, gameId, period = 'all') => {
    const rr = W.rng(p.id + gameId + period);
    const bonus = period === 'all' ? 1.08 : period === 'weekly' ? 1.02 : 0.96;
    return Math.round(W.clamp(W.skillScore(p.rating, rr) * bonus, 100, 999));
  };
  const OPP_NAMES = ['Ashgrove', 'BlueFinch', 'CopperJay', 'DuskRider', 'Elmstone', 'FrostByte', 'GreyMatter', 'HollowPoint', 'Indigo', 'Juniper', 'KiloWatt', 'LowTide', 'Monarch', 'NorthStar', 'Oakley', 'Pinecone', 'Quantum', 'RedShift', 'SilverFox', 'Thistle', 'Undertow', 'Voltage', 'Willow', 'Yarrow', 'Zenith', 'Arcadia', 'Boreal', 'Cobalt', 'Delta9', 'Fennec'];
  const COUNTRIES = CC;
  W.makeOpponent = (rating) => {
    const name = W.pick(OPP_NAMES) + (Math.random() < 0.5 ? '' : W.randInt(2, 99));
    return { id: 'x' + W.hash(name), name, rating: Math.round(rating + W.rand(-140, 140)), hue: W.randInt(0, 359), country: W.pick(COUNTRIES), winRate: W.rand(0.44, 0.61) };
  };

  /* ---------- Seed challenges ---------- */
  const seedCh = [
    ['reaction', 'Sub-250 or bust', 'Think your reflexes are sharper than mine? Five rounds, lowest average wins.', '1v1', 1, 250, 4, 5],
    ['math', 'Speed arithmetic duel', 'Mixed operations, 60 seconds. I don’t miss multiplication tables.', '1v1', 2, 500, 9, 14],
    ['memory', 'Symbol savant', 'Medium symbols mode. Beat my best sequence and the pot is yours.', 'bo3', 2, 300, 2, 30],
    ['typing', 'Keyboard warriors only', 'Standard passage. Accuracy matters — don’t mash.', '1v1', 2, 150, 17, 3],
    ['pattern', 'Hard mode logic', 'Hard pattern set. Only real problem-solvers need apply.', 'lobby', 3, 200, 11, 22],
    ['reaction', 'Decoy gauntlet', 'Hard reaction with decoys. False starts will cost you.', 'bo3', 3, 750, 1, 40],
    ['math', 'Easy money?', 'Easy difficulty, quick game. Prove you are faster.', '1v1', 1, 100, 33, 8],
    ['typing', 'Sprint to 100 WPM', 'If you can type over 100 WPM, step up.', 'lobby', 3, 400, 6, 50],
    ['memory', 'Digit gauntlet', 'Easy digits, but I can remember 11. Can you?', '1v1', 1, 200, 24, 12],
    ['pattern', 'Sequence shark', 'Medium patterns. Best of three rounds.', 'bo3', 2, 350, 14, 18],
  ];
  W.FORMATS = {
    '1v1': { name: 'Head-to-head', icon: 'swords', desc: 'One round. Highest score wins the pot.' },
    bo3: { name: 'Best of 3', icon: 'refresh', desc: 'Three rounds. Win two to take the pot.' },
    lobby: { name: 'Open lobby', icon: 'users', desc: 'Up to 8 entrants. Top score takes all.' },
    target: { name: 'Score target', icon: 'target', desc: 'Beat a fixed target score to win.' },
  };
  W.SEED_CHALLENGES = seedCh.map(([game, title, desc, format, difficulty, stake, pi, hrsLeft], i) => {
    const p = W.PLAYERS[pi];
    const rr = W.rng('ch' + i);
    const rounds = format === 'bo3' ? [0, 1, 2].map(() => W.skillScore(p.rating, rr)) : [W.skillScore(p.rating, rr)];
    const lobbyScores = format === 'lobby' ? [0, 1, 2].map(() => W.skillScore(W.PLAYERS[Math.floor(rr() * 50)].rating, rr)) : [];
    return {
      id: 'c' + (i + 1), game, title, desc, format, difficulty, stake, creator: p.id,
      creatorRounds: rounds, lobbyScores, entrants: format === 'lobby' ? 1 + lobbyScores.length : 1,
      maxEntrants: format === 'lobby' ? 8 : 2,
      created: Date.now() - (2 + i * 3) * 6e4 * 7,
      expires: Date.now() + hrsLeft * HOUR,
    };
  });

  /* ---------- Tournaments (anchored to calendar weeks) ---------- */
  const now = new Date();
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  const WEEK_START = monday.getTime(), WEEK_END = WEEK_START + 7 * DAY;
  const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
  W.TOURNAMENTS = [
    { id: 't1', name: 'Reflex Royale', edition: 'Week ' + (Math.floor((WEEK_START - new Date(now.getFullYear(), 0, 1)) / (7 * DAY)) + 1), game: 'reaction', prize: 250000, entry: 500, players: 1842, max: 2048, start: WEEK_START, end: WEEK_END, attempts: 3, flagship: true, desc: 'The flagship weekly reflex tournament. Three attempts, your best run counts. Top 100 share the prize pool.' },
    { id: 't2', name: 'Mind Palace Cup', edition: 'Weekly', game: 'memory', prize: 120000, entry: 250, players: 964, max: 1024, start: WEEK_START + DAY, end: WEEK_END - DAY, attempts: 3, desc: 'Sequence memory at its finest. Medium difficulty, symbols mode.' },
    { id: 't3', name: 'Keystroke Grand Prix', edition: 'Daily', game: 'typing', prize: 40000, entry: 100, players: 611, max: 1000, start: todayEnd - DAY, end: todayEnd, attempts: 2, desc: 'A daily sprint for the fastest typists on WAGER.' },
    { id: 't4', name: 'Number Crunch Open', edition: 'Next week', game: 'math', prize: 150000, entry: 300, players: 402, max: 2048, start: WEEK_END, end: WEEK_END + 5 * DAY, attempts: 3, desc: 'Sixty seconds of mental arithmetic, three attempts, one champion.' },
    { id: 't5', name: 'Pattern Masters Invitational', edition: 'Season 4', game: 'pattern', prize: 200000, entry: 400, players: 233, max: 512, start: WEEK_END + 2 * DAY, end: WEEK_END + 6 * DAY, attempts: 3, desc: 'Hard pattern puzzles for the sharpest analytical minds.' },
    { id: 't6', name: 'Blitz Chess Arena', edition: 'Launch event', game: 'chess', prize: 500000, entry: 1000, players: 1290, max: 4096, start: WEEK_END + 9 * DAY, end: WEEK_END + 11 * DAY, attempts: 1, locked: true, desc: 'Celebrate the launch of ranked chess with the biggest prize pool in WAGER history.' },
    { id: 't7', name: 'Reflex Royale', edition: 'Previous week', game: 'reaction', prize: 250000, entry: 500, players: 2048, max: 2048, start: WEEK_START - 7 * DAY, end: WEEK_START, attempts: 3, winner: 'p0', desc: 'Last week’s flagship reflex tournament.' },
    { id: 't8', name: 'Speed Typing Sprint', edition: 'Monthly', game: 'typing', prize: 90000, entry: 200, players: 880, max: 1024, start: WEEK_START - 12 * DAY, end: WEEK_START - 3 * DAY, attempts: 3, winner: 'p3', desc: 'Monthly typing championship.' },
  ];
  W.tournament = (id) => W.TOURNAMENTS.find((t) => t.id === id);
  W.tStatus = (t) => (Date.now() < t.start ? 'upcoming' : Date.now() < t.end ? 'live' : 'completed');
  W.tStandings = (t) => {
    const rr = W.rng('st' + t.id);
    return W.PLAYERS.slice(0, 45)
      .map((p) => ({ p, s: rr() }))
      .sort((a, b) => a.s - b.s)
      .slice(0, 25)
      .map(({ p }) => ({ id: p.id, name: p.name, hue: p.hue, country: p.country, score: W.playerBest(p, t.game, t.id) }))
      .sort((a, b) => b.score - a.score);
  };
  W.PRIZE_SPLIT = [['1st', 0.3], ['2nd', 0.18], ['3rd', 0.12], ['4th – 10th', 0.2], ['11th – 100th', 0.2]];
})(window.W);
