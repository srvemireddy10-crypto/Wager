/* WAGER — persistent player state (localStorage). Virtual points only. */
(function (W) {
  const KEY = 'wager.state.v1';
  const fresh = () => ({
    user: { name: 'Player' + W.randInt(1000, 9999), hue: 95, balance: 10000, xp: 0, rating: 1500, joined: Date.now(), country: 'US', streak: 0, bestStreak: 0 },
    history: [],
    myChallenges: [],
    accepted: {},
    tournaments: {},
    notifications: [
      { id: 1, text: 'Welcome to WAGER! <b>10,000 virtual points</b> have been added to your balance.', icon: 'gift', ts: Date.now(), read: false },
      { id: 2, text: '<b>Reflex Royale</b> is live — 250,000 point prize pool.', icon: 'trophy', ts: Date.now() - 36e5, read: false },
      { id: 3, text: 'New game added: <b>Precision Challenge</b> is coming soon.', icon: 'sparkle', ts: Date.now() - 9e6, read: false },
    ],
    settings: { sound: true },
    lastBonus: 0,
    onboarded: false,
    tx: [],
  });

  let state;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    state = saved ? Object.assign(fresh(), saved) : fresh();
  } catch (e) { state = fresh(); }

  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage unavailable */ }
    W.emit('state');
  };

  W.Store = {
    get: () => state,
    save,
    reset() { state = fresh(); state.onboarded = true; save(); },

    balance(delta, reason) {
      state.user.balance = Math.max(0, Math.round(state.user.balance + delta));
      state.tx.unshift({ delta, reason, ts: Date.now() });
      state.tx = state.tx.slice(0, 60);
      save();
    },
    canAfford: (n) => state.user.balance >= n,

    notify(text, icon = 'bell') {
      state.notifications.unshift({ id: Date.now() + Math.random(), text, icon, ts: Date.now(), read: false });
      state.notifications = state.notifications.slice(0, 40);
      save();
    },
    unread: () => state.notifications.filter((n) => !n.read).length,

    record(m) {
      m.id = 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      m.ts = Date.now();
      const xp = Math.round(12 + (m.score || 0) / 7);
      m.xp = xp;
      state.user.xp += xp;
      if (m.result === 'win') { state.user.streak++; state.user.bestStreak = Math.max(state.user.bestStreak, state.user.streak); }
      else if (m.result === 'loss') state.user.streak = 0;
      if (m.ratingDelta) state.user.rating = Math.max(800, state.user.rating + m.ratingDelta);
      state.history.unshift(m);
      state.history = state.history.slice(0, 400);
      save();
      return m;
    },

    level() {
      const xp = state.user.xp;
      const lvl = Math.floor(Math.sqrt(xp / 60)) + 1;
      const cur = (lvl - 1) ** 2 * 60, next = lvl ** 2 * 60;
      return { lvl, xp, cur, next, pct: (xp - cur) / (next - cur) };
    },

    best(gameId) {
      return state.history.filter((m) => m.game === gameId && m.score != null && m.result !== 'forfeit').reduce((b, m) => Math.max(b, m.score), 0);
    },

    stats() {
      const h = state.history.filter((m) => m.mode !== 'practice');
      const wins = h.filter((m) => m.result === 'win').length;
      const losses = h.filter((m) => m.result === 'loss' || m.result === 'forfeit').length;
      const decided = wins + losses;
      const net = state.history.reduce((s, m) => s + (m.delta || 0), 0);
      return { matches: state.history.length, competitive: h.length, wins, losses, winRate: decided ? wins / decided : 0, net, bestStreak: state.user.bestStreak };
    },

    gameStats(gameId) {
      const h = state.history.filter((m) => m.game === gameId);
      const comp = h.filter((m) => m.mode !== 'practice');
      const wins = comp.filter((m) => m.result === 'win').length;
      const scored = h.filter((m) => m.score != null);
      return {
        played: h.length, wins, comp: comp.length,
        winRate: comp.length ? wins / comp.length : 0,
        best: this.best(gameId),
        avg: scored.length ? Math.round(scored.reduce((s, m) => s + m.score, 0) / scored.length) : 0,
      };
    },

    globalRank() {
      const above = W.PLAYERS.filter((p) => p.rating > state.user.rating).length;
      if (above < W.PLAYERS.length) return above + 1;
      return W.PLAYERS.length + 1 + Math.round((W.PLAYERS[W.PLAYERS.length - 1].rating - state.user.rating) * 9.5 + 40);
    },

    claimBonus() {
      const ready = Date.now() - state.lastBonus > 864e5;
      if (!ready) return false;
      state.lastBonus = Date.now();
      this.balance(500, 'Daily bonus');
      return true;
    },
  };
})(window.W);
