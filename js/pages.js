/* WAGER — shared components + content pages. Every number shown here comes from Supabase. */
(function (W) {
  const P = (W.Pages = W.Pages || {});
  const icon = W.icon;
  const me = () => W.Auth.profile;

  W.COUNTRIES = [['AR', 'Argentina'], ['AU', 'Australia'], ['AT', 'Austria'], ['BE', 'Belgium'], ['BR', 'Brazil'], ['CA', 'Canada'], ['CL', 'Chile'], ['CN', 'China'], ['CO', 'Colombia'], ['CZ', 'Czechia'], ['DK', 'Denmark'], ['EG', 'Egypt'], ['FI', 'Finland'], ['FR', 'France'], ['DE', 'Germany'], ['GR', 'Greece'], ['HK', 'Hong Kong'], ['IN', 'India'], ['ID', 'Indonesia'], ['IE', 'Ireland'], ['IL', 'Israel'], ['IT', 'Italy'], ['JP', 'Japan'], ['KE', 'Kenya'], ['MY', 'Malaysia'], ['MX', 'Mexico'], ['NL', 'Netherlands'], ['NZ', 'New Zealand'], ['NG', 'Nigeria'], ['NO', 'Norway'], ['PK', 'Pakistan'], ['PE', 'Peru'], ['PH', 'Philippines'], ['PL', 'Poland'], ['PT', 'Portugal'], ['RO', 'Romania'], ['SA', 'Saudi Arabia'], ['SG', 'Singapore'], ['ZA', 'South Africa'], ['KR', 'South Korea'], ['ES', 'Spain'], ['SE', 'Sweden'], ['CH', 'Switzerland'], ['TW', 'Taiwan'], ['TH', 'Thailand'], ['TR', 'Türkiye'], ['UA', 'Ukraine'], ['AE', 'United Arab Emirates'], ['GB', 'United Kingdom'], ['US', 'United States'], ['VN', 'Vietnam']];
  W.countryOptions = (sel, emptyLabel = 'Prefer not to say') => `<option value="">${emptyLabel}</option>` + W.COUNTRIES.map(([c, n]) => `<option value="${c}" ${sel === c ? 'selected' : ''}>${n}</option>`).join('');

  W.level = (xp) => {
    const lvl = Math.floor(Math.sqrt((xp || 0) / 60)) + 1, cur = (lvl - 1) ** 2 * 60, next = lvl ** 2 * 60;
    return { lvl, cur, next, pct: ((xp || 0) - cur) / (next - cur) };
  };
  W.skeleton = (h = 120) => `<div class="skeleton" style="height:${h}px"></div>`;
  W.emptyState = (ic, title, body, cta = '') => `<div class="empty">${icon(ic, 36)}<h3>${title}</h3><p>${body}</p>${cta}</div>`;
  W.userLink = (u, size = 32) => `<a class="player-cell" href="#/u/${u.id}">${W.userAvatar(u, size)}<span>${W.esc(u.username)}</span>${u.country ? `<span class="cc">${W.esc(u.country)}</span>` : ''}</a>`;
  W.alive = (root) => root && root.isConnected;

  /* ---------- Shared components ---------- */
  const isNew = (g) => Date.now() - g.added < 21 * 864e5;
  W.playsLabel = (g, plays) => (!g.playable ? 'In development' : plays ? `${W.fmt(plays)} play${plays === 1 ? '' : 's'} this week` : 'No plays yet this week');

  // Personal stats line + Find Match for a playable game (used on the Games page).
  W.gameMine = (g, s, signedIn) => {
    if (!signedIn) return '<span class="dim">Sign in to track your stats</span>';
    if (!s || (!s.runs && !s.games_played)) return '<span class="dim">Not played yet</span>';
    return `<span title="Your rating in ${W.esc(g.name)}">${icon('chart', 12)}${s.rating}</span><span title="Personal best">${icon('star', 12)}${s.highest_score || '—'}</span><span title="PvP record">${s.games_played ? `${s.wins}W ${s.losses}L` : `${s.runs} runs`}</span>`;
  };
  W.gameCard = (g, { compact = false, plays, mm = false, mine = null, signedIn = false, queue = 0 } = {}) => {
    const c = W.CATS[g.cat].color;
    const mmRow = mm && g.playable && !compact ? `
          <div class="gcard-mm">
            <div class="gcard-mine" data-mine="${g.id}">${W.gameMine(g, mine, signedIn)}</div>
            <button class="btn btn-primary btn-sm" data-href="#/quick?game=${g.id}&auto=1" aria-label="Find a ${W.esc(g.name)} match">${icon('zap', 13)}Find match</button>
          </div>
          <div class="gcard-q" data-qc="${g.id}">${queue ? `<span class="live-dot"></span>${queue} searching now` : ''}</div>` : '';
    return `
      <article class="gcard ${g.playable ? '' : 'soon'} ${compact ? 'compact' : ''}" style="--c:${c}" data-href="#/play/${g.id}" tabindex="0" role="link" aria-label="${W.esc(g.name)}">
        <div class="gcard-art">${W.art(g)}
          ${compact ? '' : `<div class="gcard-tags">${W.catPill(g.cat, 'glass')}${isNew(g) ? '<span class="pill lime">New</span>' : `<span class="pill glass">${W.diff(g.difficulty)}</span>`}</div>`}
          ${!g.playable && !compact ? '<span class="pill glass soon-flag">Coming soon</span>' : ''}
        </div>
        <div class="gcard-body">
          ${compact ? `<div style="display:flex;gap:8px;align-items:center">${W.catPill(g.cat)}${isNew(g) ? '<span class="pill lime">New</span>' : ''}</div>` : ''}
          <h3>${g.name}</h3>
          <p>${g.desc}</p>
          <div class="gcard-foot">
            <span class="gcard-players" data-plays="${g.id}">${g.playable ? '<span class="live-dot"></span>' : ''}${W.playsLabel(g, plays)}</span>
            ${compact ? '' : `<span class="play-btn">${g.playable ? icon('play', 12) + (mm ? 'Practice' : 'Play') : icon('clock', 13) + 'Soon'}</span>`}
          </div>${mmRow}
        </div>
      </article>`;
  };
  W.fillPlays = (root, popular) => {
    const map = {}; (popular || []).forEach((p) => (map[p.game_id] = p.plays));
    root.querySelectorAll('[data-plays]').forEach((el) => {
      const g = W.game(el.dataset.plays);
      el.innerHTML = (g.playable ? '<span class="live-dot"></span>' : '') + W.playsLabel(g, map[g.id]);
    });
  };

  W.challengeCard = (c) => {
    const g = W.game(c.game_id), col = W.CATS[g.cat].color;
    const mine = c.is_mine;
    return `
      <article class="card ch-card">
        <div class="ch-top">
          <span class="ch-game-ic" style="--c:${col}">${icon(g.icon, 20)}</span>
          <div class="ch-meta"><b>${W.esc(c.title)}</b><small>${g.name} · ${W.diff(c.difficulty)}</small></div>
          <span class="pill">${icon(c.visibility === 'private' ? 'lock' : 'swords', 12)}${c.visibility === 'private' ? 'Private' : 'Head-to-head'}</span>
        </div>
        <p class="ch-desc">${W.esc(c.description || 'No description.')}</p>
        <div class="ch-facts">
          <div class="ch-fact"><small>Entry</small><b>${c.stake ? W.pts(c.stake) : 'Free'}</b></div>
          <div class="ch-fact"><small>Pot</small><b class="gold">${c.stake ? W.pts(c.stake * 2) : '—'}</b></div>
          <div class="ch-fact"><small>Expires</small><b><span data-countdown="${new Date(c.expires_at).getTime()}">${W.duration(new Date(c.expires_at) - Date.now())}</span></b></div>
        </div>
        <div class="ch-foot">
          <div class="ch-creator">${W.userAvatar(c.creator, 28)}<span>${W.esc(c.creator.username)} <small>${W.fmt(c.creator.rating)}</small></span></div>
          ${mine ? '<span class="pill lime">Yours</span>' : `<button class="btn btn-primary btn-sm" data-accept="${c.id}">${icon('swords', 15)}Accept</button>`}
        </div>
      </article>`;
  };

  const sectionHead = (title, ic, sub, link, linkLabel = 'View all') => `
    <div class="section-head"><div><h2>${icon(ic, 20)}${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div>${link ? `<a class="link" href="${link}">${linkLabel}${icon('chevronRight', 14)}</a>` : ''}</div>`;

  const matchRow = (m, live) => {
    const g = W.game(m.game_id);
    return `<div class="list-row" ${m.id && !live ? '' : ''}>
      <span class="ch-game-ic" style="--c:${W.CATS[g.cat].color};width:36px;height:36px;border-radius:10px">${icon(g.icon, 17)}</span>
      <div class="lr-main"><b>${W.esc(m.p1.username)} <span class="dim">vs</span> ${W.esc(m.p2.username)}</b><small>${g.name} · ${m.mode === 'challenge' ? 'Challenge' : 'Ranked'} · ${live ? 'in progress' : W.timeAgo(new Date(m.ended_at).getTime())}</small></div>
      ${live ? '<span class="pill red live">Live</span>' : `<b class="mono"><span class="${m.p1_won ? 'lime' : ''}">${m.s1 ?? '—'}</span> <span class="dim">–</span> <span class="${m.p2_won ? 'lime' : ''}">${m.s2 ?? '—'}</span></b>`}
    </div>`;
  };

  /* ======================= HOME ======================= */
  P.home = () => {
    const featured = W.GAMES.filter((g) => g.featured);
    const recentGames = W.GAMES.slice().sort((a, b) => b.added - a.added).slice(0, 4);
    return {
      title: 'Home',
      html: `
      <section class="hero">
        <div class="hero-grid"></div>
        <div class="hero-copy">
          <div class="hero-word">WAGER</div>
          <h1>Challenge anyone.<br><em>Prove your skill.</em></h1>
          <p class="hero-sub">Compete against players around the world in fast-paced skill-based games. Challenge opponents, improve your rankings, and become the best.</p>
          <div class="hero-cta">
            <a class="btn btn-primary btn-lg" href="#/quick">${icon('play', 16)}PLAY NOW</a>
            <a class="btn btn-ghost btn-lg" href="#/games">${icon('grid', 18)}EXPLORE GAMES</a>
          </div>
          <div class="hero-trust" data-trust>${W.skeleton(30)}</div>
        </div>
        <div class="hero-visual" aria-hidden="true">
          <div class="hv-card hv-match" data-hv>
            <div class="hv-top"><span class="pill lime">${icon('shield', 12)}Server-verified</span><span class="pill">${icon('zap', 12)}Real-time PvP</span></div>
            <div class="hv-vs">
              <div class="hv-player">${W.avatar('You', 52, 95)}<b>You</b><span class="score lime">?</span></div>
              <div class="vs">VS</div>
              <div class="hv-player">${W.avatar('?', 52, 200)}<b>Real opponent</b><span class="score">?</span></div>
            </div>
            <div class="hv-bar"><i></i></div>
          </div>
          <div class="hv-card hv-stat hv-s1"><span class="hv-ic">${icon('users', 18)}</span><div><small>Matchmaking</small><b>Real players only</b></div></div>
          <div class="hv-card hv-stat gold hv-s2"><span class="hv-ic">${icon('shield', 18)}</span><div><small>Every score</small><b>Checked server-side</b></div></div>
        </div>
      </section>

      <div class="ticker hide" data-ticker><div class="ticker-track" data-ticker-track></div></div>

      <div class="stats-row" data-stats>
        ${['users', 'swords', 'target', 'trophy'].map(() => `<div class="card stat-card">${W.skeleton(46)}</div>`).join('')}
      </div>

      ${sectionHead('Featured games', 'sparkle', 'Five games are live with real multiplayer. More are on the way.', '#/games', 'All games')}
      <div class="grid-games">${featured.map((g) => W.gameCard(g)).join('')}</div>

      <div class="two-col" style="margin-top:44px">
        <div>${sectionHead('Live matches', 'zap', null, '#/quick', 'Find a match')}<div class="card list-card" data-live>${W.skeleton(160)}</div></div>
        <div>${sectionHead('Recently completed', 'history', null, '#/history', 'My history')}<div class="card list-card" data-recent>${W.skeleton(160)}</div></div>
      </div>

      <div class="two-col" style="margin-top:44px">
        <div>${sectionHead('Most popular this week', 'flame', null, '#/games')}<div class="card list-card" data-popular>${W.skeleton(160)}</div></div>
        <div>${sectionHead('Top-ranked players', 'trophy', null, '#/leaderboards', 'Leaderboards')}<div class="card list-card" data-topplayers>${W.skeleton(160)}</div></div>
      </div>

      ${sectionHead('Available challenges', 'swords', 'Open challenges posted by real players.', '#/challenges')}
      <div class="ch-grid" data-ch>${W.skeleton(200)}</div>

      ${sectionHead('Recently added', 'rocket', 'The newest additions to the WAGER library.', '#/games?sort=recent')}
      <div class="grid-games" style="grid-template-columns:repeat(auto-fill,minmax(260px,1fr))">${recentGames.map((g) => W.gameCard(g, { compact: true })).join('')}</div>

      ${W.footer()}`,
      async mount(root) {
        if (!W.configured) return;
        let d;
        try { d = await W.rpc('get_dashboard'); } catch (e) { root.querySelector('[data-stats]').innerHTML = `<div class="card card-pad" style="grid-column:1/-1">${W.esc(W.errMsg(e))}</div>`; return; }
        if (!W.alive(root)) return;
        const stat = (ic, val, lbl, gold) => `<div class="card stat-card ${gold ? 'gold' : ''}"><span class="s-ic">${icon(ic, 22)}</span><div><div class="s-val">${W.fmt(val)}</div><div class="s-lbl">${lbl}</div></div></div>`;
        root.querySelector('[data-stats]').innerHTML = stat('users', d.online, 'Players online now') + stat('zap', d.active_matches, 'Matches in progress') + stat('swords', d.matches_today, 'Matches completed today', true) + stat('target', d.open_challenges, 'Open challenges', true);
        root.querySelector('[data-trust]').innerHTML = d.top_players.length
          ? `<div class="avatar-stack">${d.top_players.map((p) => W.userAvatar(p, 30)).join('')}</div><span><b style="color:#fff">${W.fmt(d.total_players)}</b> registered player${d.total_players === 1 ? '' : 's'} · <b style="color:#fff">${W.fmt(d.online)}</b> online</span>`
          : `<span><b style="color:#fff">${W.fmt(d.total_players)}</b> registered player${d.total_players === 1 ? '' : 's'} — be one of the first to compete.</span>`;
        W.fillPlays(root, d.popular);

        root.querySelector('[data-live]').innerHTML = d.live.length ? d.live.map((m) => matchRow(m, true)).join('') : W.emptyState('zap', 'No live matches right now', 'Start one — you’ll be matched with the next player who queues.', '<a class="btn btn-primary btn-sm" href="#/quick">Quick match</a>');
        root.querySelector('[data-recent]').innerHTML = d.recent.length ? d.recent.map((m) => matchRow(m, false)).join('') : W.emptyState('history', 'No completed matches yet', 'Results appear here the moment a match is verified.');
        const maxP = d.popular.length ? d.popular[0].plays : 1;
        root.querySelector('[data-popular]').innerHTML = d.popular.length ? d.popular.slice(0, 5).map((p, i) => {
          const g = W.game(p.game_id);
          return `<div class="list-row" data-href="#/play/${g.id}"><span class="lr-rank r${i + 1}">${i + 1}</span><span class="lr-thumb">${W.art(g, { key: 'pop' })}</span>
            <div class="lr-main"><b>${g.name}</b><small>${W.fmt(p.matches)} PvP · ${W.fmt(p.plays - p.matches)} practice</small><div class="bar-mini" style="--c:${W.CATS[g.cat].color}"><i style="width:${(p.plays / maxP) * 100}%"></i></div></div>
            <span class="gcard-players">${W.fmt(p.plays)} plays</span></div>`;
        }).join('') : W.emptyState('flame', 'No plays this week yet', 'Popularity is based on real matches played in the last 7 days.');
        root.querySelector('[data-topplayers]').innerHTML = d.top_players.length ? d.top_players.map((p, i) => `
          <div class="list-row" data-href="#/u/${p.id}"><span class="lr-rank r${i + 1}">${i + 1}</span>${W.userAvatar(p, 40)}
            <div class="lr-main"><b>${W.esc(p.username)} ${p.country ? `<span class="cc">${W.esc(p.country)}</span>` : ''}</b><small>${W.tierBadge(p.rating)} · ${p.wins}W / ${p.games_played} played</small></div>
            <div style="text-align:right"><b class="mono">${W.fmt(p.rating)}</b><br><small class="muted">rating</small></div></div>`).join('')
          : W.emptyState('trophy', 'No ranked players yet', 'Win a ranked match to claim the top spot.');
        root.querySelector('[data-ch]').innerHTML = d.challenges.length ? d.challenges.map(W.challengeCard).join('') : `<div class="card" style="grid-column:1/-1">${W.emptyState('swords', 'No open challenges', 'Post one and let another player try to beat your score.', '<a class="btn btn-primary btn-sm" href="#/challenges?tab=create">Create challenge</a>')}</div>`;
        if (d.recent.length >= 3) {
          const items = d.recent.map((m) => {
            const w = m.p1_won ? m.p1 : m.p2_won ? m.p2 : null, l = m.p1_won ? m.p2 : m.p1;
            return w ? `<span class="ticker-item">${W.userAvatar(w, 22)}<b>${W.esc(w.username)}</b> beat <b>${W.esc(l.username)}</b> in ${W.gameName(m.game_id)} · ${Math.max(m.s1 ?? 0, m.s2 ?? 0)} pts</span>` : `<span class="ticker-item">${icon('swords', 15, 'gold')}<b>${W.esc(m.p1.username)}</b> and <b>${W.esc(m.p2.username)}</b> drew in ${W.gameName(m.game_id)}</span>`;
          }).join('');
          root.querySelector('[data-ticker-track]').innerHTML = items + items;
          root.querySelector('[data-ticker]').classList.remove('hide');
        }
      },
    };
  };

  W.footer = () => `
    <footer class="footer">
      <div>
        <div class="brand" style="padding:0 0 12px"><span class="brand-mark">${W.logo(20)}</span><span class="brand-name">WAGER</span></div>
        <p style="max-width:320px">The home of skill-based competition. Challenge anyone, anywhere, in games where only skill decides the outcome.</p>
      </div>
      <div><h5>Play</h5><a href="#/games">All games</a><a href="#/quick">Quick match</a><a href="#/challenges">Challenges</a><a href="#/tournaments">Tournaments</a></div>
      <div><h5>Compete</h5><a href="#/leaderboards">Leaderboards</a><a href="#/profile">My profile</a><a href="#/history">Match history</a></div>
      <div><h5>Fair play</h5><a href="#/fairplay">How scores are verified</a></div>
      <div class="footer-legal"><span style="display:flex;align-items:center;gap:10px"><span class="badge-18">18+</span>WAGER uses non-transferable virtual competition points only. Points have no cash value and cannot be purchased, withdrawn or exchanged.</span><span>© ${new Date().getFullYear()} WAGER. All rights reserved.</span></div>
    </footer>`;

  P.fairplay = () => ({
    title: 'Fair play',
    html: `<div class="page-head"><div><span class="eyebrow">${icon('shield', 14)}Fair play</span><h1 style="margin-top:8px">How scores are verified</h1><p>WAGER never trusts a score sent by a browser. Here is exactly what the server checks for each game.</p></div></div>
      <div class="card card-pad" style="display:flex;flex-direction:column;gap:14px;max-width:820px">
        <div class="kv"><span>Mental Math</span><b style="text-align:right;max-width:520px;font-weight:500">Problems are revealed one at a time; the server checks every answer and times the 60 seconds itself.</b></div>
        <div class="kv"><span>Pattern Recognition</span><b style="text-align:right;max-width:520px;font-weight:500">Puzzles arrive without answers; the server judges each choice and measures total time.</b></div>
        <div class="kv"><span>Memory Master</span><b style="text-align:right;max-width:520px;font-weight:500">Sequences are revealed round by round; the server judges each reproduction and rejects replies faster than the sequence could be watched.</b></div>
        <div class="kv"><span>Typing Race</span><b style="text-align:right;max-width:520px;font-weight:500">The server picks the passage, compares your text character-by-character and uses its own clock for WPM. Impossible speeds are rejected.</b></div>
        <div class="kv"><span>Reaction Test</span><b style="text-align:right;max-width:520px;font-weight:500">The server issues the wait schedule. Reaction times are measured in your browser (network latency would make server timing unfair) and are checked against the server clock and human limits.</b></div>
        <div class="kv"><span>Both players</span><b style="text-align:right;max-width:520px;font-weight:500">Get identical server-generated content for the match. Results are applied once, atomically; stats and ratings can’t be edited from the browser.</b></div>
      </div>`,
  });

  /* ======================= GAME LIBRARY ======================= */
  P.games = (params, q) => {
    const st = { q: q.q || '', cat: q.cat || 'All', sort: q.sort || 'popular', diff: 'any', playable: false };
    let plays = {}, mine = {}, queues = {}, countsTimer = null;
    const signedIn = () => Boolean(W.Auth.signedIn && W.Auth.profile);
    const counts = Object.keys(W.CATS).reduce((o, k) => ((o[k] = W.GAMES.filter((g) => g.cat === k).length), o), {});
    const list = () => {
      const gs = W.GAMES.filter((g) =>
        (st.cat === 'All' || g.cat === st.cat) && (st.diff === 'any' || g.difficulty === +st.diff) && (!st.playable || g.playable) &&
        (!st.q || (g.name + ' ' + g.cat + ' ' + g.desc).toLowerCase().includes(st.q.toLowerCase())));
      const sorters = {
        popular: (a, b) => (plays[b.id] || 0) - (plays[a.id] || 0) || (b.playable - a.playable) || a.name.localeCompare(b.name),
        recent: (a, b) => b.added - a.added, az: (a, b) => a.name.localeCompare(b.name), diff: (a, b) => a.difficulty - b.difficulty,
      };
      return gs.sort(sorters[st.sort] || sorters.popular);
    };
    const renderGrid = (root) => {
      const gs = list();
      root.querySelector('[data-grid]').innerHTML = gs.length ? gs.map((g) => W.gameCard(g, { plays: plays[g.id], mm: true, mine: mine[g.id], signedIn: signedIn(), queue: queues[g.id] || 0 })).join('') :`<div class="empty" style="grid-column:1/-1">${icon('search', 40)}<h3>No games found</h3><p>Try a different search or clear your filters.</p><button class="btn btn-ghost" data-clear>Clear filters</button></div>`;
      root.querySelector('[data-meta]').textContent = `${gs.length} game${gs.length === 1 ? '' : 's'}${st.cat !== 'All' ? ' in ' + st.cat : ''}${st.q ? ` matching “${st.q}”` : ''}`;
      root.querySelectorAll('.cat-tile').forEach((t) => t.classList.toggle('on', t.dataset.cat === st.cat));
      root.querySelectorAll('[data-chip]').forEach((t) => t.classList.toggle('on', t.dataset.chip === st.cat));
    };
    return {
      title: 'All Games',
      html: `
        <div class="page-head"><div><span class="eyebrow">${icon('grid', 14)}Game library</span><h1 style="margin-top:8px">All games</h1><p>${W.PLAYABLE.length} games live with real multiplayer, ${W.GAMES.length - W.PLAYABLE.length} more in development. Every match is decided by skill alone.</p></div></div>
        <div class="cat-tiles">${Object.entries(W.CATS).map(([k, c]) => `<button class="cat-tile" data-cat="${k}" style="--c:${c.color}">${icon(c.icon, 24)}<b>${k}</b><small>${counts[k]} game${counts[k] === 1 ? "" : "s"} · ${c.blurb}</small></button>`).join('')}</div>
        <div class="lib-tools">
          <label class="search">${icon('search', 18)}<input data-search placeholder="Search games…" value="${W.esc(st.q)}" aria-label="Search games"></label>
          <select class="select" data-sort aria-label="Sort"><option value="popular">Sort: Most played this week</option><option value="recent">Sort: Recently added</option><option value="diff">Sort: Difficulty</option><option value="az">Sort: A–Z</option></select>
          <select class="select" data-diff aria-label="Difficulty"><option value="any">Any difficulty</option><option value="1">Easy</option><option value="2">Medium</option><option value="3">Hard</option></select>
          <button class="chip" data-playable>${icon('play', 12)}Playable now</button>
        </div>
        <div class="chips" style="margin-bottom:18px"><button class="chip" data-chip="All">All</button>${Object.entries(W.CATS).map(([k, c]) => `<button class="chip" data-chip="${k}" style="--c:${c.color}">${icon(c.icon, 14)}${k}<span class="count">${counts[k]}</span></button>`).join('')}</div>
        <div class="result-meta" data-meta></div>
        <div class="grid-games" data-grid></div>`,
      async mount(root) {
        root.querySelector('[data-sort]').value = st.sort;
        renderGrid(root);
        root.addEventListener('click', (e) => {
          const cat = e.target.closest('[data-cat],[data-chip]');
          if (cat) { const v = cat.dataset.cat || cat.dataset.chip; st.cat = st.cat === v && cat.dataset.cat ? 'All' : v; renderGrid(root); }
          const pl = e.target.closest('[data-playable]');
          if (pl) { st.playable = !st.playable; pl.classList.toggle('on', st.playable); renderGrid(root); }
          if (e.target.closest('[data-clear]')) { Object.assign(st, { q: '', cat: 'All', diff: 'any', playable: false }); root.querySelector('[data-search]').value = ''; root.querySelector('[data-diff]').value = 'any'; root.querySelector('[data-playable]').classList.remove('on'); renderGrid(root); }
        });
        root.querySelector('[data-search]').addEventListener('input', (e) => { st.q = e.target.value.trim(); renderGrid(root); });
        root.querySelector('[data-sort]').addEventListener('change', (e) => { st.sort = e.target.value; renderGrid(root); });
        root.querySelector('[data-diff]').addEventListener('change', (e) => { st.diff = e.target.value; renderGrid(root); });
        if (!W.configured) return;
        const paintQueues = () => root.querySelectorAll('[data-qc]').forEach((el) => {
          const n = queues[el.dataset.qc] || 0;
          el.innerHTML = n ? `<span class="live-dot"></span>${n} searching now` : '';
        });
        const loadQueues = async () => { try { queues = (await W.rpc('queue_counts')).queues || {}; if (W.alive(root)) paintQueues(); } catch (e) { /* optional */ } };
        countsTimer = setInterval(() => { if (!W.alive(root)) return clearInterval(countsTimer); loadQueues(); }, 10000);
        try {
          const [d, prof, qc] = await Promise.all([
            W.rpc('get_dashboard'),
            signedIn() ? W.rpc('get_profile', { p_user: null }).catch(() => null) : null,
            W.rpc('queue_counts').catch(() => ({ queues: {} })),
          ]);
          if (!W.alive(root)) return;
          d.popular.forEach((p) => (plays[p.game_id] = p.plays));
          if (prof) prof.stats.forEach((s) => (mine[s.game_id] = s));
          queues = qc.queues || {};
          renderGrid(root);
        } catch (e) { /* counts are optional */ }
      },
      unmount() { clearInterval(countsTimer); },
    };
  };

  /* ======================= LEADERBOARDS ======================= */
  P.leaderboards = () => {
    const st = { board: 'global', period: 'all', country: '' };
    const metric = () => (st.board === 'global' ? (st.period === 'all' ? 'Rating' : 'Rating gained') : st.period === 'all' ? 'Best score' : 'Best score (period)');
    const render = async (root) => {
      root.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === st.board));
      root.querySelectorAll('[data-period]').forEach((b) => b.classList.toggle('on', b.dataset.period === st.period));
      root.querySelector('[data-unit]').textContent = metric();
      const body = root.querySelector('[data-rows]'), pod = root.querySelector('[data-podium]');
      body.innerHTML = `<tr><td colspan="6">${W.skeleton(200)}</td></tr>`;
      let rows;
      try { rows = await W.rpc('get_leaderboard', { p_board: st.board, p_period: st.period, p_country: st.country || null }); }
      catch (e) { body.innerHTML = `<tr><td colspan="6" class="muted">${W.esc(W.errMsg(e))}</td></tr>`; return; }
      if (!W.alive(root)) return;
      const fmtVal = (v) => (st.board === 'global' && st.period !== 'all' ? (v > 0 ? '+' : '') + W.fmt(v) : W.fmt(v));
      const top = rows.filter((r) => r.rank <= 3);
      const medal = ['#E2C77E', '#CFD6CF', '#D4955E'];
      pod.innerHTML = top.length === 3 ? [1, 0, 2].map((i) => {
        const r = top[i];
        return `<a class="pod p${i + 1}" style="--pc:${medal[i]}" href="#/u/${r.id}">${W.userAvatar(r, i === 0 ? 76 : 60)}<div class="medal">${i + 1}</div><b>${W.esc(r.username)}</b><small>${r.country ? W.esc(r.country) + ' · ' : ''}${W.tierBadge(r.rating)}</small><div class="val">${fmtVal(r.value)}</div><small>${metric().toLowerCase()}</small></a>`;
      }).join('') : '';
      if (!rows.length) {
        body.innerHTML = `<tr><td colspan="6">${W.emptyState('trophy', 'No ranked players yet', st.board === 'global' ? 'Players appear here after their first verified ranked or challenge match.' : 'Play this game (practice counts) to post a verified score.', `<a class="btn btn-primary btn-sm" href="${st.board === 'global' ? '#/quick' : '#/play/' + st.board}">Play now</a>`)}</td></tr>`;
        return;
      }
      let html = '', prev = 0;
      rows.forEach((r) => {
        if (r.rank > prev + 1) html += `<tr><td colspan="6" class="muted" style="text-align:center;padding:8px">· · ·</td></tr>`;
        prev = r.rank;
        html += `<tr class="${r.is_me ? 'me' : ''}"><td><span class="rank-n">${r.rank}</span></td><td>${W.userLink(r)}${r.is_me ? ' <span class="pill lime" style="height:20px">You</span>' : ''}</td><td>${W.tierBadge(r.rating)}</td><td class="mono muted">${W.fmt(r.games_played)}</td><td class="mono muted">${r.win_pct != null ? Math.round(r.win_pct) + '%' : '—'}</td><td class="t-right mono"><b>${fmtVal(r.value)}</b></td></tr>`;
      });
      if (W.Auth.signedIn && !rows.some((r) => r.is_me)) html += `<tr class="me"><td><span class="rank-n">—</span></td><td>${W.userLink(Object.assign({ id: me().id }, me()))}</td><td colspan="3" class="muted">Not ranked on this board yet</td><td class="t-right"><a class="link" href="${st.board === 'global' ? '#/quick' : '#/play/' + st.board}">Play now</a></td></tr>`;
      body.innerHTML = html;
    };
    const p = me();
    return {
      title: 'Leaderboards',
      html: `
        <div class="page-head"><div><span class="eyebrow">${icon('chart', 14)}Rankings</span><h1 style="margin-top:8px">Leaderboards</h1><p>Live rankings built from verified matches only. Weekly boards reset Monday 00:00 UTC; monthly boards on the 1st.</p></div>
          ${p ? `<div class="card" style="padding:14px 18px;display:flex;gap:22px;align-items:center">
            <div><small class="muted">Your rating</small><div style="font-family:var(--display);font-size:22px;font-weight:700">${W.fmt(p.rating)}</div></div>
            <div><small class="muted">Global rank</small><div style="font-family:var(--display);font-size:22px;font-weight:700">${p.rank ? '#' + W.fmt(p.rank) : '—'}</div></div>
            <div><small class="muted">Tier</small><div style="padding-top:6px">${W.tierBadge(p.rating)}</div></div></div>` : ''}
        </div>
        <div class="tabs"><button data-tab="global">${icon('globe', 16)}Global</button>${W.PLAYABLE.map((g) => `<button data-tab="${g.id}">${icon(g.icon, 16)}${g.name}</button>`).join('')}</div>
        <div class="lb-tools">
          <div class="seg"><button data-period="all">All-time</button><button data-period="week">Weekly</button><button data-period="month">Monthly</button></div>
          <select class="select" data-country style="width:auto;min-width:200px;height:42px;background-color:var(--bg2)" aria-label="Country">${W.countryOptions('', 'All countries')}</select>
        </div>
        <div class="podium" data-podium></div>
        <div class="card table-wrap"><table class="table"><thead><tr><th>#</th><th>Player</th><th>Tier</th><th>Played</th><th>Win %</th><th class="t-right" data-unit>Rating</th></tr></thead><tbody data-rows></tbody></table></div>`,
      mount(root) {
        if (!W.configured) return;
        render(root);
        root.addEventListener('click', (e) => {
          const t = e.target.closest('[data-tab]'); if (t) { st.board = t.dataset.tab; render(root); }
          const pp = e.target.closest('[data-period]'); if (pp) { st.period = pp.dataset.period; render(root); }
        });
        root.querySelector('[data-country]').addEventListener('change', (e) => { st.country = e.target.value; render(root); });
      },
    };
  };

  /* ======================= PROFILE ======================= */
  W.ACHIEVEMENTS = [
    { id: 'first_match', name: 'First Blood', desc: 'Finish your first game', icon: 'play' },
    { id: 'first_win', name: 'Victor', desc: 'Win a PvP match', icon: 'trophy' },
    { id: 'streak3', name: 'Hot Hand', desc: 'Win 3 in a row', icon: 'flame' },
    { id: 'polymath', name: 'Polymath', desc: 'Score in all 5 games', icon: 'grid' },
    { id: 'elite_run', name: 'Elite Run', desc: 'Score 800+ in any game', icon: 'star' },
    { id: 'challenger', name: 'Challenger', desc: 'Create a challenge', icon: 'swords' },
    { id: 'regular', name: 'Regular', desc: 'Play 25 PvP matches', icon: 'history' },
    { id: 'gold_tier', name: 'Gold Tier', desc: 'Reach 1300 rating', icon: 'shield' },
  ];

  const spark = (vals) => {
    if (vals.length < 2) return `<div class="empty" style="padding:30px">${icon('chart', 30)}<p style="margin:0">Finish a few games to see the score trend.</p></div>`;
    const w = 600, h = 120, max = Math.max(...vals, 100), min = Math.min(...vals, 0);
    const pts = vals.map((v, i) => [(i / (vals.length - 1)) * w, h - 10 - ((v - min) / (max - min || 1)) * (h - 24)]);
    const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><defs><linearGradient id="sg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#B6F34A" stop-opacity=".28"/><stop offset="1" stop-color="#B6F34A" stop-opacity="0"/></linearGradient></defs><path d="${line} L${w} ${h} L0 ${h}Z" fill="url(#sg)"/><path d="${line}" fill="none" stroke="#B6F34A" stroke-width="2.5" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`;
  };

  W.playerTag = (n) => (n == null || n === '' ? '' : '#' + String(n).replace('#', '').padStart(5, '0'));

  W.historyRow = (m) => {
    const g = W.game(m.game_id);
    const label = { win: 'WIN', loss: 'LOSS', draw: 'DRAW', practice: 'PRACTICE', active: 'IN PROGRESS', abandoned: 'NO RESULT' }[m.result] || m.result.toUpperCase();
    const mode = m.mode === 'practice' ? 'Practice' : m.mode === 'ranked' ? 'Ranked' : 'Challenge';
    const pointsDelta = m.mode === 'challenge' && m.stake ? (m.result === 'win' ? m.stake : m.result === 'loss' ? -m.stake : 0) : null;
    return `<tr ${m.mode !== 'practice' ? `data-href="#/match/${m.id}" style="cursor:pointer"` : ''}>
      <td class="muted" style="font-size:13px">${W.fmtDate(new Date(m.ts).getTime())}</td>
      <td><div class="player-cell"><span class="ch-game-ic" style="--c:${W.CATS[g.cat].color};width:32px;height:32px;border-radius:9px">${icon(g.icon, 16)}</span>${g.name}</div></td>
      <td><span class="pill">${mode}</span>${m.reason === 'forfeit' ? ' <span class="pill red">Forfeit</span>' : ''}</td>
      <td>${m.opponent ? `<div class="player-cell" style="font-weight:500">${W.userAvatar(m.opponent, 26)}${W.esc(m.opponent.username)}</div>` : '<span class="dim">—</span>'}</td>
      <td class="mono"><b>${m.my_score ?? '—'}</b>${m.opponent ? ` <span class="dim">vs ${m.opp_score ?? '—'}</span>` : ''}</td>
      <td><span class="result-pill ${m.result === 'abandoned' || m.result === 'active' ? 'draw' : m.result}">${label}</span></td>
      <td class="t-right mono">${m.rating_delta ? W.delta(m.rating_delta, ' rtg') : ''}${pointsDelta ? ' ' + W.delta(pointsDelta, ' pts') : ''}${!m.rating_delta && !pointsDelta ? '<span class="dim">—</span>' : ''}</td>
    </tr>`;
  };

  P.profile = (params) => {
    let userId = params.id || null;
    return {
      title: 'Profile',
      html: `<div data-prof>${W.skeleton(260)}<div style="height:18px"></div>${W.skeleton(400)}</div>`,
      async mount(root) {
        let d, hist = [];
        try {
          // #/u/42 or #/u/00042 → look up by public player number
          if (userId && /^#?\d{1,12}$/.test(userId)) {
            const resolved = await W.rpc('resolve_player', { p_no: Number(String(userId).replace('#', '')) });
            if (!resolved) { root.innerHTML = W.emptyState('user', 'Player not found', `No player has the ID ${W.esc(W.playerTag(userId))}.`, '<a class="btn btn-ghost" href="#/leaderboards">Browse leaderboards</a>'); return; }
            userId = resolved;
          }
          d = await W.rpc('get_profile', { p_user: userId });
          if (d.is_self) hist = await W.rpc('get_history', { p_limit: 6 });
        } catch (e) { root.innerHTML = W.emptyState('user', 'Profile unavailable', W.esc(W.errMsg(e))); return; }
        if (!W.alive(root)) return;
        const u = d.user, lv = W.level(u.xp);
        const statsBy = {}; d.stats.forEach((s) => (statsBy[s.game_id] = s));
        const unlocked = new Set(d.achievements.map((a) => a.name));
        const decided = u.wins + u.losses;
        root.innerHTML = `
          <section class="prof-hero" style="--h:${u.avatar_hue}">
            <div class="prof-banner"></div>
            <div class="prof-main">
              ${W.userAvatar(u, 112)}
              <div class="prof-id">
                <h1>${W.esc(u.username)} <span class="pill lime">Level ${lv.lvl}</span></h1>
                <div class="meta">${u.player_no ? `<button class="pid" data-pid title="Copy profile link">${icon('user', 13)}Player ID ${W.playerTag(u.player_no)}${icon('link', 12)}</button>` : ''}<span>${W.tierBadge(u.rating)}</span><span>${icon('chart', 14)} ${W.fmt(u.rating)} rating</span><span>${icon('globe', 14)} ${d.rank ? 'Global #' + W.fmt(d.rank) : 'Unranked'}</span>${u.country ? `<span>${W.esc((W.COUNTRIES.find((c) => c[0] === u.country) || [0, u.country])[1])}</span>` : ''}<span>${icon('calendar', 14)} Joined ${new Date(u.created_at).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}</span></div>
                <div class="xp"><div class="t-row"><span>XP progress</span><span><b>${W.fmt(u.xp - lv.cur)}</b> / ${W.fmt(lv.next - lv.cur)}</span></div><div class="progress"><i style="width:${lv.pct * 100}%"></i></div></div>
              </div>
              ${d.is_self ? `<div style="display:flex;gap:10px;padding-bottom:4px"><button class="btn btn-ghost" data-edit>${icon('settings', 16)}Edit profile</button><a class="btn btn-primary" href="#/quick">${icon('zap', 16)}Play</a></div>` : ''}
            </div>
          </section>
          <div class="prof-grid">
            <div style="display:flex;flex-direction:column;gap:18px">
              <div class="kpis">
                <div class="card kpi"><small>PvP matches</small><b>${W.fmt(u.games_played)}</b></div>
                <div class="card kpi"><small>Wins · Losses · Draws</small><b>${u.wins} · ${u.losses} · ${u.draws}</b></div>
                <div class="card kpi"><small>Win rate</small><b>${decided ? Math.round((u.wins / u.games_played) * 100) + '%' : '—'}</b></div>
                <div class="card kpi"><small>Best win streak</small><b>${u.best_streak}</b></div>
              </div>
              <div class="card card-pad"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px"><h3 style="font-size:16px">Score trend</h3><span class="muted" style="font-size:12px">Last ${d.trend.length} verified runs</span></div>${spark(d.trend)}</div>
              <div class="card table-wrap"><table class="table"><thead><tr><th>Game</th><th>PvP</th><th>Win %</th><th>Runs</th><th>Average</th><th>Rating</th><th class="t-right">Best</th></tr></thead><tbody>
                ${W.PLAYABLE.map((g) => { const s = statsBy[g.id]; return `<tr data-href="#/play/${g.id}" style="cursor:pointer"><td><div class="player-cell"><span class="ch-game-ic" style="--c:${W.CATS[g.cat].color};width:32px;height:32px;border-radius:9px">${icon(g.icon, 16)}</span>${g.name}</div></td><td class="mono">${s ? s.games_played : 0}</td><td class="mono">${s && s.games_played ? Math.round(s.win_percentage) + '%' : '—'}</td><td class="mono">${s ? s.runs : 0}</td><td class="mono">${s && s.runs ? Math.round(s.average_score) : '—'}</td><td class="mono">${s ? s.rating : '—'}</td><td class="t-right mono"><b class="${s && s.highest_score ? 'lime' : 'dim'}">${s && s.highest_score ? s.highest_score : '—'}</b></td></tr>`; }).join('')}
              </tbody></table></div>
              ${d.is_self ? `<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;padding:18px 18px 4px"><h3 style="font-size:16px">Recent matches</h3><a class="link" href="#/history">Full history${icon('chevronRight', 14)}</a></div>
                ${hist.length ? `<div class="table-wrap"><table class="table"><tbody>${hist.map(W.historyRow).join('')}</tbody></table></div>` : W.emptyState('history', 'No matches yet', 'Your verified results will appear here.', '<a class="btn btn-primary" href="#/quick">Find a match</a>')}</div>` : ''}
            </div>
            <div class="side-stack">
              ${d.is_self ? `<div class="card side-card"><h4>${icon('wallet', 16)}Points</h4>
                <div style="font-family:var(--display);font-size:30px;font-weight:700;display:flex;align-items:center;gap:10px"><span class="coin" style="width:22px;height:22px"></span>${W.fmt(u.points)}</div>
                <p class="muted" style="font-size:12px;margin:4px 0 14px">Virtual, non-transferable · no cash value</p>
                ${(d.transactions || []).map((t) => `<div class="kv"><span>${W.esc(t.reason)}</span>${W.delta(t.delta)}</div>`).join('') || '<p class="dim" style="font-size:13px">No transactions yet.</p>'}
                ${(d.transactions || []).length ? `<button class="btn btn-ghost btn-sm btn-block" style="margin-top:12px" data-alltx>See full points history</button>` : ''}</div>` : ''}
              <div class="card side-card"><h4>${icon('medal', 16)}Achievements <span class="muted" style="margin-left:auto;font-weight:500;font-size:12px">${unlocked.size}/${W.ACHIEVEMENTS.length}</span></h4>
                <div class="ach-grid">${W.ACHIEVEMENTS.map((a) => { const ok = unlocked.has(a.id); return `<div class="ach ${ok ? '' : 'locked'}" title="${a.desc}"><div class="ach-ic">${icon(ok ? a.icon : 'lock', 18)}</div><b>${a.name}</b><small>${a.desc}</small></div>`; }).join('')}</div>
              </div>
            </div>
          </div>`;
        const ed = root.querySelector('[data-edit]'); if (ed) ed.onclick = () => W.openSettings();
        const tx = root.querySelector('[data-alltx]'); if (tx) tx.onclick = () => W.openTransactions();
        const pid = root.querySelector('[data-pid]');
        if (pid) pid.onclick = async () => {
          const link = `${location.origin}${location.pathname}#/u/${u.player_no}`;
          try { await navigator.clipboard.writeText(link); W.toast(`Profile link copied · ${W.esc(W.playerTag(u.player_no))}`, 'success', 'link'); }
          catch (e) { W.toast(`Player ID ${W.esc(W.playerTag(u.player_no))} · ${W.esc(link)}`, 'info', 'user'); }
        };
      },
    };
  };

  /* ======================= MATCH HISTORY ======================= */
  P.history = () => {
    const st = { game: '', mode: '', result: '' };
    const PAGE = 25;
    let offset = 0, seq = 0;
    const filtered = () => st.game || st.mode || st.result;
    const render = async (root, append = false) => {
      const box = root.querySelector('[data-rows]');
      const mySeq = ++seq;
      if (!append) { offset = 0; box.innerHTML = W.skeleton(240); }
      const more = box.querySelector('[data-hmore]'); if (more) { more.disabled = true; more.textContent = 'Loading…'; }
      let h;
      try { h = await W.rpc('get_history', { p_game: st.game || null, p_mode: st.mode || null, p_result: st.result || null, p_limit: PAGE, p_offset: offset }); }
      catch (e) {
        if (append) { W.toast(W.esc(W.errMsg(e)), 'error'); if (more) { more.disabled = false; more.textContent = 'Load more'; } }
        else box.innerHTML = W.emptyState('history', 'Couldn’t load history', W.esc(W.errMsg(e)), '<button class="btn btn-ghost" data-hretry>Try again</button>');
        return;
      }
      if (!W.alive(root) || mySeq !== seq) return;
      offset += h.length;
      const moreBtn = h.length === PAGE ? `<div style="padding:14px;text-align:center"><button class="btn btn-ghost btn-sm" data-hmore>Load more</button></div>` : '';
      if (append) {
        box.querySelector('tbody').insertAdjacentHTML('beforeend', h.map(W.historyRow).join(''));
        box.querySelector('[data-hmore]')?.parentElement.remove();
        box.insertAdjacentHTML('beforeend', moreBtn);
        return;
      }
      box.innerHTML = h.length
        ? `<div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>Game</th><th>Mode</th><th>Opponent</th><th>Score</th><th>Result</th><th class="t-right">Change</th></tr></thead><tbody>${h.map(W.historyRow).join('')}</tbody></table></div>${moreBtn}`
        : W.emptyState('history', filtered() ? 'No matches match these filters' : 'No match history yet', filtered() ? 'Try adjusting the filters above.' : 'Play your first game and it will show up here.', filtered() ? '' : '<a class="btn btn-primary" href="#/quick">Find a match</a>');
    };
    const p = me();
    return {
      title: 'Match History',
      html: `
        <div class="page-head"><div><span class="eyebrow">${icon('history', 14)}Your record</span><h1 style="margin-top:8px">Match history</h1><p>Every verified match, challenge and practice run you have played.</p></div></div>
        <div class="kpis" style="margin-bottom:18px">
          <div class="card kpi"><small>PvP matches</small><b>${W.fmt(p.games_played)}</b></div>
          <div class="card kpi"><small>Wins</small><b class="lime">${p.wins}</b></div>
          <div class="card kpi"><small>Losses</small><b class="red">${p.losses}</b></div>
          <div class="card kpi"><small>Rating</small><b>${W.fmt(p.rating)}</b></div>
        </div>
        <div class="lib-tools">
          <select class="select" data-f="game"><option value="">All games</option>${W.PLAYABLE.map((g) => `<option value="${g.id}">${g.name}</option>`).join('')}</select>
          <select class="select" data-f="mode"><option value="">All modes</option><option value="ranked">Ranked</option><option value="challenge">Challenge</option><option value="practice">Practice</option></select>
          <div class="seg" data-res><button data-r="" class="on">All</button><button data-r="win">Wins</button><button data-r="loss">Losses</button><button data-r="draw">Draws</button></div>
        </div>
        <div class="card" data-rows></div>`,
      mount(root) {
        render(root);
        root.querySelector('[data-rows]').addEventListener('click', (e) => {
          if (e.target.closest('[data-hmore]')) render(root, true);
          if (e.target.closest('[data-hretry]')) render(root);
        });
        root.querySelectorAll('[data-f]').forEach((s) => s.addEventListener('change', () => { st[s.dataset.f] = s.value; render(root); }));
        root.querySelector('[data-res]').addEventListener('click', (e) => {
          const b = e.target.closest('[data-r]'); if (!b) return;
          st.result = b.dataset.r;
          root.querySelectorAll('[data-r]').forEach((x) => x.classList.toggle('on', x === b));
          render(root);
        });
      },
    };
  };

  /* ======================= PRIVACY & TERMS ======================= */
  const legal = (title, eyebrow, updated, sections) => ({
    title,
    html: `
      <div class="page-head"><div><span class="eyebrow">${icon('shield', 14)}${eyebrow}</span><h1 style="margin-top:8px">${title}</h1><p>Last updated ${updated}</p></div></div>
      <div class="card card-pad legal">${sections.map(([h, body]) => `<section><h3>${h}</h3>${body}</section>`).join('')}</div>`,
  });
  const REPO = 'https://github.com/srvemireddy10-crypto/Wager';
  P.privacy = () => legal('Privacy policy', 'Your data', 'November 29, 2026', [
    ['What WAGER is', '<p>WAGER is a skill-competition website. Players compete in mini-games for rating and <b>virtual points that have no cash value</b> and cannot be bought, sold, transferred or withdrawn.</p>'],
    ['What we collect', `<ul>
      <li><b>From Google sign-in:</b> your Google account ID, email address, name and profile picture. We never see your Google password.</li>
      <li><b>Profile details you choose:</b> username, optional profile picture you upload, optional country and avatar color.</li>
      <li><b>Gameplay data:</b> matches, scores, answers and timings needed to verify results, ratings, statistics, achievements, challenges, notifications and virtual-point transactions.</li>
      <li><b>Activity and technical data:</b> when you were last active (to show online status), rate-limit counters, and error reports from the app (the error message, page and browser type) to help fix bugs.</li></ul>`],
    ['How it is used', '<p>To run your account, match you with opponents, verify and record results, show leaderboards and profiles, prevent cheating and abuse, and keep the service working. We do not sell your data or use it for advertising.</p>'],
    ['What other players can see', '<p>Your username, profile picture, country (if set), player ID, ratings, statistics, achievements and match results are public. Your email address and point balance are visible only to you.</p>'],
    ['Where it is stored', '<p>Data is stored with <a class="link" href="https://supabase.com" target="_blank" rel="noopener">Supabase</a> (database, authentication, realtime and file storage). Sign-in is provided by Google. These providers process data on our behalf under their own terms.</p>'],
    ['Cookies and local storage', '<p>WAGER stores your sign-in session and sound preference in your browser’s local storage. There are no advertising or third-party tracking cookies.</p>'],
    ['Retention and deletion', `<p>Your data is kept while your account exists. Error reports are deleted after 30 days. To delete your account and data, contact the operator through the <a class="link" href="${REPO}/issues" target="_blank" rel="noopener">project’s GitHub page</a>.</p>`],
    ['Children', '<p>WAGER is not directed at children under 13, and they may not create an account.</p>'],
    ['Changes', '<p>If this policy changes, the date above will change. Significant changes will be announced on the site.</p>'],
  ]);
  P.terms = () => legal('Terms of use', 'Rules of play', 'November 29, 2026', [
    ['Accepting these terms', '<p>By creating an account or playing on WAGER you agree to these terms. If you don’t agree, don’t use the service.</p>'],
    ['Virtual points only', '<p>WAGER is a skill competition, not gambling. Points are <b>virtual, non-transferable and have no monetary value</b>. They cannot be purchased, sold, traded, exchanged for anything of value, or withdrawn. No real money is ever deposited, staked or paid out.</p>'],
    ['Your account', '<p>You must be at least 13 years old. Use one account per person and keep it secure. Usernames must not impersonate others or be offensive; we may change or remove names that are.</p>'],
    ['Fair play', '<p>Results are verified on the server. Don’t use bots, scripts, modified clients, multiple accounts or collusion to gain an advantage, and don’t attempt to disrupt or overload the service. Runs that fail validation score zero, and accounts that cheat may be reset or removed.</p>'],
    ['Availability', '<p>WAGER is provided “as is”. Features may change, and the service may be interrupted or discontinued. We aren’t liable for lost points, ratings or progress.</p>'],
    ['Contact', `<p>Questions or reports: use the <a class="link" href="${REPO}/issues" target="_blank" rel="noopener">project’s GitHub page</a>.</p>`],
  ]);

  /* ======================= TOURNAMENTS (future phase) ======================= */
  /* ---------- Practice hub (#/practice) — risk-free solo runs ---------- */
  P.practice = () => {
    const DKEY = 'wager.practiceDiff';
    let diff = 2;
    try { diff = [1, 2, 3].includes(+localStorage.getItem(DKEY)) ? +localStorage.getItem(DKEY) : 2; } catch (e) { /* storage optional */ }
    let mine = {};
    const signedIn = () => Boolean(W.Auth.signedIn && W.Auth.profile);
    const games = W.GAMES.filter((g) => g.playable);
    const bandText = { 1: 'Levels 1–2 · warm-up pace', 2: 'Levels 2–4 · match pace', 3: 'Levels 4–5 · tougher than most matches' };
    const tile = (g) => {
      const s = mine[g.id];
      const stat = !signedIn() ? '<span class="dim">Sign in to save personal bests</span>'
        : s && s.runs ? `<span>${icon('star', 12)}Best ${s.highest_score}</span><span>${icon('refresh', 12)}${s.runs} run${s.runs === 1 ? '' : 's'}</span>`
        : '<span class="dim">No practice runs yet</span>';
      return `<article class="pr-tile" style="--c:${W.CATS[g.cat].color}">
        <div class="pr-art">${W.art(g, { key: 'pr' })}</div>
        <div class="pr-body">
          <div class="pr-top">${W.catPill(g.cat)}<span class="dim pr-dur">${icon('clock', 12)}${g.duration}</span></div>
          <h3>${g.name}</h3>
          <div class="pr-stat" data-prstat="${g.id}">${stat}</div>
          <button class="btn btn-primary btn-sm btn-block" data-go="${g.id}" aria-label="Practice ${W.esc(g.name)}">${icon('play', 13)}Practice</button>
        </div>
      </article>`;
    };
    const renderTiles = (root) => { root.querySelector('[data-prgrid]').innerHTML = games.map(tile).join(''); };
    const renderDiff = (root) => {
      root.querySelectorAll('[data-pd]').forEach((b) => { b.classList.toggle('on', +b.dataset.pd === diff); b.setAttribute('aria-pressed', String(+b.dataset.pd === diff)); });
      root.querySelector('[data-pdnote]').textContent = bandText[diff];
    };
    return {
      title: 'Practice',
      html: `
        <div class="page-head"><div><span class="eyebrow">${icon('target', 14)}Practice arena</span><h1 style="margin-top:8px">Practice</h1>
          <p>Warm up, learn the games and chase personal bests. Nothing is on the line here.</p></div></div>
        <div class="pr-safe-wrap"><div class="pr-safe card">
          <div><span class="pr-ic">${icon('shield', 18)}</span><b>No points at stake</b><small>Your balance never changes</small></div>
          <div><span class="pr-ic">${icon('chart', 18)}</span><b>Rating untouched</b><small>No rating gained or lost</small></div>
          <div><span class="pr-ic">${icon('swords', 18)}</span><b>Record stays clean</b><small>Not counted as wins or losses</small></div>
          <div><span class="pr-ic gold">${icon('star', 18)}</span><b>Progress still counts</b><small>Personal bests and XP are saved</small></div>
        </div></div>
        <div class="pr-bar">
          <div class="field" style="margin:0"><span class="label">Difficulty</span>
            <div class="seg" role="group" aria-label="Practice difficulty">${[1, 2, 3].map((d) => `<button data-pd="${d}">${W.diff(d)}</button>`).join('')}</div></div>
          <small class="dim" data-pdnote></small>
        </div>
        <div class="pr-grid" data-prgrid></div>
        <p class="dim pr-foot">${icon('zap', 13)}Ready for the real thing? <a class="lime" href="#/quick">Find a ranked match</a></p>`,
      async mount(root) {
        renderDiff(root); renderTiles(root);
        root.addEventListener('click', (e) => {
          const d = e.target.closest('[data-pd]');
          if (d) { diff = +d.dataset.pd; try { localStorage.setItem(DKEY, String(diff)); } catch (er) { /* optional */ } return renderDiff(root); }
          const go = e.target.closest('[data-go]');
          if (go) location.hash = `#/play/${go.dataset.go}?d=${diff}&go=1`;
        });
        if (!signedIn()) return;
        try {
          const prof = await W.rpc('get_profile', { p_user: null });
          if (!W.alive(root)) return;
          mine = {}; (prof.stats || []).forEach((s) => (mine[s.game_id] = s));
          renderTiles(root);
        } catch (e) { /* stats are optional on this page */ }
      },
    };
  };

  P.tournaments = () => ({
    title: 'Tournaments',
    html: `
      <div class="page-head"><div><span class="eyebrow">${icon('trophy', 14)}Weekly competitions</span><h1 style="margin-top:8px">Tournaments</h1><p>Scheduled tournaments with brackets and prize pools are planned for the next phase.</p></div></div>
      <section class="td-hero">
        <div class="bg">${W.art(W.game('reaction'), { key: 'tour' })}</div>
        <div class="td-content">
          <div><span class="pill blue">${icon('rocket', 12)}In development</span>
            <h1>Tournaments are coming</h1>
            <p class="muted" style="max-width:560px">Until then, every ranked match and challenge already counts toward the live weekly and monthly leaderboards.</p>
            <div style="display:flex;gap:10px;margin-top:18px;flex-wrap:wrap"><a class="btn btn-primary" href="#/leaderboards">${icon('chart', 16)}Weekly leaderboard</a><a class="btn btn-ghost" href="#/challenges">${icon('swords', 16)}Browse challenges</a></div>
          </div>
        </div>
      </section>
      <div class="card card-pad" style="margin-top:18px">
        <h3 style="font-size:16px;margin-bottom:10px">What’s planned</h3>
        <ul class="rules">
          <li>Scheduled events with registration windows and limited attempts</li>
          <li>Standings computed from server-verified scores only</li>
          <li>Virtual-point prize pools split across the top finishers</li>
        </ul>
      </div>`,
  });

  /* ======================= GATES ======================= */
  P.gate = (target) => ({
    title: 'Sign in',
    html: `<div class="gate">
      <div class="brand-mark" style="width:60px;height:60px;border-radius:18px;margin:0 auto 18px">${W.logo(34)}</div>
      <h1>Sign in to play</h1>
      <p class="muted">${W.esc(target)} needs a WAGER account so your matches, stats and rankings are saved and verified.</p>
      <button class="btn btn-google btn-lg" data-signin>${W.googleIcon()}Continue with Google</button>
      <p class="hint" style="margin-top:10px">New here? Signing in creates your free account. By continuing you agree to the <a class="link" href="#/terms">Terms</a> and <a class="link" href="#/privacy">Privacy policy</a>.</p>
      <p class="hint" style="margin-top:14px">Your first sign-in creates your WAGER profile with 10,000 virtual points.</p>
    </div>`,
  });

  P.setup = () => ({
    title: 'Setup required',
    html: `<div class="gate" style="max-width:640px;text-align:left">
      <span class="pill gold">${icon('settings', 12)}Setup required</span>
      <h1 style="margin-top:12px">Connect WAGER to Supabase</h1>
      <p class="muted">The app needs a Supabase project for accounts, the database and multiplayer.</p>
      <ol class="setup-steps">
        <li>Create a Supabase project and run the SQL files in <code>supabase/migrations/</code> in order.</li>
        <li>Enable the Google provider in Supabase Auth and add your Google OAuth client ID and secret.</li>
        <li>Copy <code>js/config.example.js</code> to <code>js/config.js</code> and paste your project URL and anon key.</li>
        <li>Reload this page.</li>
      </ol>
      <p class="muted">Full step-by-step instructions are in <code>SETUP.md</code>.</p>
    </div>`,
  });

  P.notFound = () => ({
    title: 'Not found',
    html: `<div class="empty" style="padding:120px 20px">${icon('search', 48)}<h3>Page not found</h3><p>The page you are looking for doesn't exist.</p><a class="btn btn-primary" href="#/">Back to home</a></div>`,
  });

  W.googleIcon = () => `<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>`;
})(window.W);
