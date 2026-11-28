/* WAGER — shared components + content pages */
(function (W) {
  const P = (W.Pages = W.Pages || {});
  const S = () => W.Store.get();
  const icon = W.icon;

  /* ---------- Shared components ---------- */
  W.livePlayers = (g) => {
    const m = Math.floor(Date.now() / 60000);
    return Math.round(g.players * (0.94 + 0.06 * Math.sin(m / 7 + W.hash(g.id) % 10)));
  };
  const isNew = (g) => Date.now() - g.added < 21 * 864e5;

  W.gameCard = (g, { compact = false } = {}) => {
    const c = W.CATS[g.cat].color;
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
            <span class="gcard-players"><span class="live-dot"></span>${W.fmt(W.livePlayers(g))} playing</span>
            ${compact ? '' : `<span class="play-btn">${g.playable ? icon('play', 12) + 'Play' : icon('bell', 13) + 'Notify me'}</span>`}
          </div>
        </div>
      </article>`;
  };

  W.normChallenge = (c) => {
    const p = W.player(c.creator);
    return Object.assign({}, c, { creatorName: p ? p.name : S().user.name, creatorHue: p ? p.hue : S().user.hue, creatorRating: p ? p.rating : S().user.rating });
  };
  W.openChallenges = () => W.SEED_CHALLENGES.filter((c) => !S().accepted[c.id] && c.expires > Date.now()).map(W.normChallenge);

  W.challengeCard = (c) => {
    const g = W.game(c.game), col = W.CATS[g.cat].color, f = W.FORMATS[c.format];
    const pot = c.format === 'lobby' ? c.stake * c.maxEntrants : c.stake * 2;
    return `
      <article class="card ch-card">
        <div class="ch-top">
          <span class="ch-game-ic" style="--c:${col}">${icon(g.icon, 20)}</span>
          <div class="ch-meta"><b>${W.esc(c.title)}</b><small>${g.name} · ${W.diff(c.difficulty)}</small></div>
          <span class="pill">${icon(f.icon, 12)}${f.name}</span>
        </div>
        <p class="ch-desc">${W.esc(c.desc)}</p>
        <div class="ch-facts">
          <div class="ch-fact"><small>Entry</small><b>${W.pts(c.stake)}</b></div>
          <div class="ch-fact"><small>Pot</small><b class="gold">${W.pts(pot)}</b></div>
          <div class="ch-fact"><small>${c.format === 'lobby' ? 'Players' : 'Expires'}</small><b>${c.format === 'lobby' ? `${c.entrants}/${c.maxEntrants}` : `<span data-countdown="${c.expires}">${W.duration(c.expires - Date.now())}</span>`}</b></div>
        </div>
        <div class="ch-foot">
          <div class="ch-creator">${W.avatar(c.creatorName, 28, c.creatorHue)}<span>${W.esc(c.creatorName)} <small>${W.fmt(c.creatorRating)}</small></span></div>
          <button class="btn btn-primary btn-sm" data-accept="${c.id}">${icon('swords', 15)}Accept</button>
        </div>
      </article>`;
  };

  W.tournamentCard = (t) => {
    const g = W.game(t.game), st = W.tStatus(t), mine = S().tournaments[t.id];
    const pill = st === 'live' ? '<span class="pill red live">Live</span>' : st === 'upcoming' ? '<span class="pill blue">Upcoming</span>' : '<span class="pill">Completed</span>';
    const timeLbl = st === 'live' ? 'Ends in' : st === 'upcoming' ? 'Starts in' : 'Ended';
    const timeVal = st === 'completed' ? W.timeAgo(t.end) : `<span data-countdown="${st === 'live' ? t.end : t.start}">${W.duration((st === 'live' ? t.end : t.start) - Date.now())}</span>`;
    return `
      <article class="card t-card" data-href="#/tournaments/${t.id}" tabindex="0" role="link">
        <div class="t-banner">${W.art(g, { key: 't' + t.id })}
          <div class="t-tags">${pill}${mine ? '<span class="pill lime">' + icon('check', 12) + 'Registered</span>' : t.locked ? '<span class="pill glass">' + icon('lock', 12) + 'Soon</span>' : `<span class="pill glass">${g.name}</span>`}</div>
          <div class="t-title"><h3>${t.name}</h3><small>${t.edition}</small></div>
        </div>
        <div class="t-body">
          <div class="t-prize">
            <div><span class="label">Prize pool</span><span class="pool"><span class="coin"></span>${W.fmt(t.prize)}</span></div>
            <div style="text-align:right"><span class="label">${timeLbl}</span><b class="mono">${timeVal}</b></div>
          </div>
          <div><div class="progress gold"><i style="width:${(t.players / t.max) * 100}%"></i></div></div>
          <div class="t-row"><span><b>${W.fmt(t.players)}</b> / ${W.fmt(t.max)} players</span><span>Entry <b>${W.fmt(t.entry)}</b></span></div>
        </div>
      </article>`;
  };

  const sectionHead = (title, ic, sub, link, linkLabel = 'View all') => `
    <div class="section-head"><div><h2>${icon(ic, 20)}${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div>${link ? `<a class="link" href="${link}">${linkLabel}${icon('chevronRight', 14)}</a>` : ''}</div>`;

  /* ======================= HOME ======================= */
  P.home = () => {
    const games = W.GAMES.filter((g) => g.featured);
    const popular = W.GAMES.slice().sort((a, b) => W.livePlayers(b) - W.livePlayers(a)).slice(0, 5);
    const maxP = W.livePlayers(popular[0]);
    const recent = W.GAMES.slice().sort((a, b) => b.added - a.added).slice(0, 4);
    const top = W.PLAYERS.slice(0, 5);
    const online = W.GAMES.reduce((s, g) => s + W.livePlayers(g), 0);
    const since = (Date.now() - new Date().setHours(0, 0, 0, 0)) / 864e5;
    const matchesToday = Math.round(48000 + since * 141000);
    const tourneys = W.TOURNAMENTS.filter((t) => W.tStatus(t) !== 'completed').slice(0, 3);
    const tick = Array.from({ length: 14 }, () => {
      const p = W.pick(W.PLAYERS), g = W.pick(W.PLAYABLE), r = Math.random();
      if (r < 0.5) return `<span class="ticker-item">${W.avatar(p.name, 22, p.hue)}<b>${p.name}</b> won ${W.pts(W.pick([100, 250, 500, 750, 1000, 2500]))} in ${g.name}</span>`;
      if (r < 0.75) return `<span class="ticker-item">${icon('flame', 15, 'gold')}<b>${p.name}</b> is on a ${W.randInt(4, 12)}-match win streak</span>`;
      return `<span class="ticker-item">${icon('trophy', 15, 'lime')}<b>${p.name}</b> set a new best in ${g.name}: <b>${W.randInt(820, 990)}</b></span>`;
    }).join('');
    const ch = W.openChallenges().slice(0, 3);
    const u = S().user;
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
          <div class="hero-trust">
            <div class="avatar-stack">${W.PLAYERS.slice(0, 5).map((p) => W.avatar(p.name, 30, p.hue)).join('')}</div>
            <span><b style="color:#fff">${W.fmt(online)}</b> players online right now</span>
          </div>
        </div>
        <div class="hero-visual" aria-hidden="true">
          <div class="hv-card hv-match">
            <div class="hv-top"><span class="pill red live">Live match</span><span class="pill">${icon('zap', 12)}Reaction Test</span></div>
            <div class="hv-vs">
              <div class="hv-player">${W.avatar(W.PLAYERS[0].name, 52, W.PLAYERS[0].hue)}<b>${W.PLAYERS[0].name}</b><span class="score lime">812</span></div>
              <div class="vs">VS</div>
              <div class="hv-player">${W.avatar(W.PLAYERS[1].name, 52, W.PLAYERS[1].hue)}<b>${W.PLAYERS[1].name}</b><span class="score">774</span></div>
            </div>
            <div class="hv-bar"><i></i></div>
          </div>
          <div class="hv-card hv-stat hv-s1"><span class="hv-ic">${icon('trending', 18)}</span><div><small>Win streak</small><b>9 matches</b></div></div>
          <div class="hv-card hv-stat gold hv-s2"><span class="hv-ic">${icon('trophy', 18)}</span><div><small>Weekly prize pool</small><b>${W.compact(810000)} pts</b></div></div>
        </div>
      </section>

      <div class="ticker"><div class="ticker-track">${tick}${tick}</div></div>

      <div class="stats-row">
        <div class="card stat-card"><span class="s-ic">${icon('users', 22)}</span><div><div class="s-val">${W.fmt(online)}</div><div class="s-lbl">Players online</div></div><span class="s-trend">+12%</span></div>
        <div class="card stat-card"><span class="s-ic">${icon('swords', 22)}</span><div><div class="s-val">${W.fmt(matchesToday)}</div><div class="s-lbl">Matches today</div></div><span class="s-trend">+8%</span></div>
        <div class="card stat-card gold"><span class="s-ic">${icon('target', 22)}</span><div><div class="s-val">${W.fmt(3480 + W.openChallenges().length)}</div><div class="s-lbl">Open challenges</div></div></div>
        <div class="card stat-card gold"><span class="s-ic">${icon('trophy', 22)}</span><div><div class="s-val">${W.compact(W.TOURNAMENTS.filter((t) => W.tStatus(t) !== 'completed').reduce((s, t) => s + t.prize, 0))}</div><div class="s-lbl">Points in tournament pools</div></div></div>
      </div>

      ${sectionHead('Featured games', 'sparkle', 'Hand-picked competitions with the most active players.', '#/games', 'All games')}
      <div class="grid-games">${games.map((g) => W.gameCard(g)).join('')}</div>

      <div class="two-col" style="margin-top:44px">
        <div>
          ${sectionHead('Most popular', 'flame', null, '#/games?sort=popular')}
          <div class="card list-card">${popular.map((g, i) => `
            <div class="list-row" data-href="#/play/${g.id}">
              <span class="lr-rank r${i + 1}">${i + 1}</span>
              <span class="lr-thumb">${W.art(g, { key: 'pop' })}</span>
              <div class="lr-main"><b>${g.name}</b><small>${g.cat}</small><div class="bar-mini" style="--c:${W.CATS[g.cat].color}"><i style="width:${(W.livePlayers(g) / maxP) * 100}%"></i></div></div>
              <span class="gcard-players"><span class="live-dot"></span>${W.compact(W.livePlayers(g))}</span>
            </div>`).join('')}
          </div>
        </div>
        <div>
          ${sectionHead('Top-ranked players', 'trophy', null, '#/leaderboards', 'Leaderboards')}
          <div class="card list-card">${top.map((p, i) => `
            <div class="list-row" data-href="#/leaderboards">
              <span class="lr-rank r${i + 1}">${i + 1}</span>
              ${W.avatar(p.name, 40, p.hue)}
              <div class="lr-main"><b>${p.name} <span class="cc">${p.country}</span></b><small>${W.tierBadge(p.rating)} · ${Math.round((p.wins / p.matches) * 100)}% win rate</small></div>
              <div style="text-align:right"><b class="mono">${W.fmt(p.rating)}</b><br><small class="muted">rating</small></div>
            </div>`).join('')}
          </div>
        </div>
      </div>

      ${sectionHead('Active challenges', 'swords', 'Open player challenges waiting for an opponent.', '#/challenges')}
      <div class="ch-grid">${ch.map(W.challengeCard).join('')}</div>

      ${sectionHead('Weekly competitions', 'trophy', 'Register, post your best score, and climb the standings.', '#/tournaments')}
      <div class="t-grid">${tourneys.map(W.tournamentCard).join('')}</div>

      ${sectionHead('Recently added', 'rocket', 'The newest additions to the WAGER library.', '#/games?sort=recent')}
      <div class="grid-games" style="grid-template-columns:repeat(auto-fill,minmax(260px,1fr))">${recent.map((g) => W.gameCard(g, { compact: true })).join('')}</div>

      ${!S().history.length ? `
      <div class="card card-pad" style="margin-top:44px;display:flex;align-items:center;gap:20px;flex-wrap:wrap;background:radial-gradient(80% 140% at 100% 50%,rgba(182,243,74,.12),transparent 60%),var(--card)">
        <span class="s-ic" style="width:52px;height:52px;border-radius:14px;display:grid;place-items:center;background:var(--lime-dim);color:var(--lime)">${icon('rocket', 24)}</span>
        <div style="flex:1;min-width:220px"><h3 style="font-size:18px">Ready for your first match, ${W.esc(u.name)}?</h3><p class="muted">Warm up in practice mode or jump straight into a ranked match. Your ${W.fmt(u.balance)} points are waiting.</p></div>
        <a class="btn btn-primary" href="#/quick">${icon('zap', 16)}Quick match</a>
      </div>` : ''}

      ${W.footer()}`,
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
      <div><h5>Company</h5><a href="#/" data-noop>About WAGER</a><a href="#/" data-noop>Fair play policy</a><a href="#/" data-noop>Responsible gaming</a><a href="#/" data-noop>Support</a></div>
      <div class="footer-legal"><span style="display:flex;align-items:center;gap:10px"><span class="badge-18">18+</span>WAGER currently uses virtual competition points only. Points have no cash value and cannot be purchased, withdrawn or exchanged.</span><span>© ${new Date().getFullYear()} WAGER. All rights reserved.</span></div>
    </footer>`;

  /* ======================= GAME LIBRARY ======================= */
  P.games = (params, q) => {
    const st = { q: q.q || '', cat: q.cat || 'All', sort: q.sort || 'popular', diff: 'any', playable: false };
    const counts = Object.keys(W.CATS).reduce((o, k) => ((o[k] = W.GAMES.filter((g) => g.cat === k).length), o), {});
    const list = () => {
      let gs = W.GAMES.filter((g) =>
        (st.cat === 'All' || g.cat === st.cat) &&
        (st.diff === 'any' || g.difficulty === +st.diff) &&
        (!st.playable || g.playable) &&
        (!st.q || (g.name + ' ' + g.cat + ' ' + g.desc).toLowerCase().includes(st.q.toLowerCase()))
      );
      const sorters = { popular: (a, b) => b.popularity - a.popularity, recent: (a, b) => b.added - a.added, players: (a, b) => W.livePlayers(b) - W.livePlayers(a), az: (a, b) => a.name.localeCompare(b.name), diff: (a, b) => a.difficulty - b.difficulty };
      return gs.sort(sorters[st.sort]);
    };
    const renderGrid = (root) => {
      const gs = list();
      root.querySelector('[data-grid]').innerHTML = gs.length ? gs.map((g) => W.gameCard(g)).join('') : `<div class="empty" style="grid-column:1/-1">${icon('search', 40)}<h3>No games found</h3><p>Try a different search or clear your filters.</p><button class="btn btn-ghost" data-clear>Clear filters</button></div>`;
      root.querySelector('[data-meta]').textContent = `${gs.length} game${gs.length === 1 ? '' : 's'}${st.cat !== 'All' ? ' in ' + st.cat : ''}${st.q ? ` matching “${st.q}”` : ''}`;
      root.querySelectorAll('.cat-tile').forEach((t) => t.classList.toggle('on', t.dataset.cat === st.cat));
      root.querySelectorAll('[data-chip]').forEach((t) => t.classList.toggle('on', t.dataset.chip === st.cat));
    };
    return {
      title: 'All Games',
      html: `
        <div class="page-head"><div><span class="eyebrow">${icon('grid', 14)}Game library</span><h1 style="margin-top:8px">All games</h1><p>${W.GAMES.length} skill-based games across six categories. Every match is decided by skill alone.</p></div></div>
        <div class="cat-tiles">${Object.entries(W.CATS).map(([k, c]) => `<button class="cat-tile" data-cat="${k}" style="--c:${c.color}">${icon(c.icon, 24)}<b>${k}</b><small>${counts[k]} games · ${c.blurb}</small></button>`).join('')}</div>
        <div class="lib-tools">
          <label class="search">${icon('search', 18)}<input data-search placeholder="Search games…" value="${W.esc(st.q)}" aria-label="Search games"></label>
          <select class="select" data-sort aria-label="Sort">
            <option value="popular">Sort: Most popular</option><option value="recent">Sort: Recently added</option><option value="players">Sort: Most players</option><option value="diff">Sort: Difficulty</option><option value="az">Sort: A–Z</option>
          </select>
          <select class="select" data-diff aria-label="Difficulty"><option value="any">Any difficulty</option><option value="1">Easy</option><option value="2">Medium</option><option value="3">Hard</option></select>
          <button class="chip" data-playable>${icon('play', 12)}Playable now</button>
        </div>
        <div class="chips" style="margin-bottom:18px"><button class="chip" data-chip="All">All</button>${Object.entries(W.CATS).map(([k, c]) => `<button class="chip" data-chip="${k}" style="--c:${c.color}">${icon(c.icon, 14)}${k}<span class="count">${counts[k]}</span></button>`).join('')}</div>
        <div class="result-meta" data-meta></div>
        <div class="grid-games" data-grid></div>`,
      mount(root) {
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
      },
    };
  };

  /* ======================= LEADERBOARDS ======================= */
  P.leaderboards = () => {
    const st = { tab: 'global', period: 'weekly' };
    const rows = () => {
      const u = S().user;
      if (st.tab === 'global') {
        const list = W.PLAYERS.map((p) => {
          const rr = W.rng(p.id + st.period);
          const adj = st.period === 'all' ? 0 : Math.round((rr() - 0.5) * (st.period === 'daily' ? 90 : 40));
          return { id: p.id, name: p.name, hue: p.hue, country: p.country, val: p.rating + adj, sub: `${Math.round((p.wins / p.matches) * 100)}%`, matches: p.matches, rating: p.rating + adj };
        });
        list.push({ id: 'me', name: u.name, hue: u.hue, country: u.country, val: u.rating, matches: S().history.length, rating: u.rating, me: true });
        return list.sort((a, b) => b.val - a.val);
      }
      const list = W.PLAYERS.map((p) => ({ id: p.id, name: p.name, hue: p.hue, country: p.country, val: W.playerBest(p, st.tab, st.period), matches: Math.round(p.matches / 5), rating: p.rating }));
      const best = W.Store.best(st.tab);
      if (best) list.push({ id: 'me', name: u.name, hue: u.hue, country: u.country, val: best, matches: W.Store.gameStats(st.tab).played, rating: u.rating, me: true });
      return list.sort((a, b) => b.val - a.val);
    };
    const render = (root) => {
      const list = rows();
      const unit = st.tab === 'global' ? 'rating' : 'best score';
      const medal = ['#E2C77E', '#CFD6CF', '#D4955E'];
      const top3 = list.slice(0, 3);
      const order = [1, 0, 2];
      root.querySelector('[data-podium]').innerHTML = order.map((i) => {
        const r = top3[i];
        return `<div class="pod p${i + 1}" style="--pc:${medal[i]}">${W.avatar(r.name, i === 0 ? 76 : 60, r.hue)}<div class="medal">${i + 1}</div><b>${W.esc(r.name)}</b><small>${r.country} · ${W.tierBadge(r.rating)}</small><div class="val">${W.fmt(r.val)}</div><small>${unit}</small></div>`;
      }).join('');
      let meIdx = list.findIndex((r) => r.me);
      const shown = list.slice(3, 50);
      const fmtRow = (r, i) => `<tr class="${r.me ? 'me' : ''}"><td><span class="rank-n">${i + 1}</span></td><td><div class="player-cell">${W.avatar(r.name, 32, r.hue)}<span>${W.esc(r.name)}${r.me ? ' <span class="pill lime" style="height:20px">You</span>' : ''}</span><span class="cc">${r.country}</span></div></td><td>${W.tierBadge(r.rating)}</td><td class="mono muted">${W.fmt(r.matches)}</td><td class="t-right mono"><b>${W.fmt(r.val)}</b></td></tr>`;
      let html = shown.map((r, i) => fmtRow(r, i + 3)).join('');
      if (meIdx === -1 || meIdx >= 50) {
        const u = S().user;
        const meRank = st.tab === 'global' ? W.Store.globalRank() : null;
        html += `<tr><td colspan="5" class="muted" style="text-align:center;padding:8px">· · ·</td></tr>`;
        html += meIdx === -1
          ? `<tr class="me"><td><span class="rank-n">—</span></td><td><div class="player-cell">${W.avatar(u.name, 32, u.hue)}<span>${W.esc(u.name)} <span class="pill lime" style="height:20px">You</span></span></div></td><td colspan="2" class="muted">No score yet</td><td class="t-right"><a class="link" href="#/play/${st.tab}">Play now</a></td></tr>`
          : `<tr class="me"><td><span class="rank-n">${W.fmt(meRank || meIdx + 1)}</span></td><td><div class="player-cell">${W.avatar(u.name, 32, u.hue)}<span>${W.esc(u.name)} <span class="pill lime" style="height:20px">You</span></span><span class="cc">${u.country}</span></div></td><td>${W.tierBadge(u.rating)}</td><td class="mono muted">${W.fmt(list[meIdx].matches)}</td><td class="t-right mono"><b>${W.fmt(list[meIdx].val)}</b></td></tr>`;
      }
      root.querySelector('[data-rows]').innerHTML = html;
      root.querySelector('[data-unit]').textContent = st.tab === 'global' ? 'Rating' : 'Best score';
      root.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === st.tab));
      root.querySelectorAll('[data-period]').forEach((b) => b.classList.toggle('on', b.dataset.period === st.period));
    };
    return {
      title: 'Leaderboards',
      html: `
        <div class="page-head"><div><span class="eyebrow">${icon('chart', 14)}Rankings</span><h1 style="margin-top:8px">Leaderboards</h1><p>The best players on WAGER, ranked by skill rating and per-game personal bests.</p></div>
          <div class="card" style="padding:14px 18px;display:flex;gap:22px;align-items:center">
            <div><small class="muted">Your rating</small><div style="font-family:var(--display);font-size:22px;font-weight:700">${W.fmt(S().user.rating)}</div></div>
            <div><small class="muted">Global rank</small><div style="font-family:var(--display);font-size:22px;font-weight:700">#${W.fmt(W.Store.globalRank())}</div></div>
            <div><small class="muted">Tier</small><div style="padding-top:6px">${W.tierBadge(S().user.rating)}</div></div>
          </div>
        </div>
        <div class="tabs"><button data-tab="global">${icon('globe', 16)}Global</button>${W.PLAYABLE.map((g) => `<button data-tab="${g.id}">${icon(g.icon, 16)}${g.name}</button>`).join('')}</div>
        <div class="lb-tools"><div class="seg"><button data-period="daily">Daily</button><button data-period="weekly">Weekly</button><button data-period="all">All-time</button></div><span class="muted" style="font-size:13px;align-self:center">${icon('clock', 14)} Updated live · resets Monday 00:00</span></div>
        <div class="podium" data-podium></div>
        <div class="card table-wrap"><table class="table"><thead><tr><th>#</th><th>Player</th><th>Tier</th><th>Matches</th><th class="t-right" data-unit>Rating</th></tr></thead><tbody data-rows></tbody></table></div>`,
      mount(root) {
        render(root);
        root.addEventListener('click', (e) => {
          const t = e.target.closest('[data-tab]'); if (t) { st.tab = t.dataset.tab; render(root); }
          const p = e.target.closest('[data-period]'); if (p) { st.period = p.dataset.period; render(root); }
        });
      },
    };
  };

  /* ======================= PROFILE ======================= */
  const ACHIEVEMENTS = [
    { id: 'first', name: 'First Blood', desc: 'Play your first match', icon: 'play', test: (s) => s.history.length >= 1 },
    { id: 'win1', name: 'Victor', desc: 'Win a competitive match', icon: 'trophy', test: (s) => s.history.some((m) => m.result === 'win') },
    { id: 'streak3', name: 'Hot Hand', desc: 'Win 3 in a row', icon: 'flame', test: (s) => s.user.bestStreak >= 3 },
    { id: 'all5', name: 'Polymath', desc: 'Play all 5 games', icon: 'grid', test: (s) => new Set(s.history.map((m) => m.game)).size >= 5 },
    { id: 's800', name: 'Elite Run', desc: 'Score 800+ in any game', icon: 'star', test: (s) => s.history.some((m) => m.score >= 800) },
    { id: 'chal', name: 'Challenger', desc: 'Create a challenge', icon: 'swords', test: (s) => s.myChallenges.length > 0 },
    { id: 'tour', name: 'Contender', desc: 'Enter a tournament', icon: 'medal', test: (s) => Object.keys(s.tournaments).length > 0 },
    { id: 'm25', name: 'Regular', desc: 'Play 25 matches', icon: 'history', test: (s) => s.history.length >= 25 },
    { id: 'r1700', name: 'Gold Tier', desc: 'Reach 1700 rating', icon: 'shield', test: (s) => s.user.rating >= 1700 },
  ];
  W.ACHIEVEMENTS = ACHIEVEMENTS;

  W.historyRow = (m) => {
    const g = W.game(m.game);
    const res = m.mode === 'practice' ? 'practice' : m.result;
    const label = { win: 'WIN', loss: 'LOSS', draw: 'DRAW', practice: 'PRACTICE', forfeit: 'FORFEIT', entry: 'SUBMITTED' }[res] || res;
    return `<tr>
      <td class="muted" style="font-size:13px">${W.fmtDate(m.ts)}</td>
      <td><div class="player-cell"><span class="ch-game-ic" style="--c:${W.CATS[g.cat].color};width:32px;height:32px;border-radius:9px">${icon(g.icon, 16)}</span>${g.name}</div></td>
      <td><span class="pill">${m.modeLabel || m.mode}</span></td>
      <td>${m.oppName ? `<div class="player-cell" style="font-weight:500">${W.avatar(m.oppName, 26, m.oppHue)}${W.esc(m.oppName)}</div>` : '<span class="dim">—</span>'}</td>
      <td class="mono"><b>${m.score ?? '—'}</b>${m.oppScore != null ? ` <span class="dim">vs ${m.oppScore}</span>` : ''}</td>
      <td><span class="result-pill ${res === 'forfeit' ? 'loss' : res}">${label}</span></td>
      <td class="t-right mono">${m.delta ? W.delta(m.delta) : '<span class="dim">—</span>'}</td>
    </tr>`;
  };

  const spark = (vals) => {
    if (vals.length < 2) return `<div class="empty" style="padding:30px">${icon('chart', 30)}<p style="margin:0">Play a few matches to see your score trend.</p></div>`;
    const w = 600, h = 120, max = Math.max(...vals, 100), min = Math.min(...vals, 0);
    const pts = vals.map((v, i) => [(i / (vals.length - 1)) * w, h - 10 - ((v - min) / (max - min || 1)) * (h - 24)]);
    const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><defs><linearGradient id="sg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#B6F34A" stop-opacity=".28"/><stop offset="1" stop-color="#B6F34A" stop-opacity="0"/></linearGradient></defs><path d="${line} L${w} ${h} L0 ${h}Z" fill="url(#sg)"/><path d="${line}" fill="none" stroke="#B6F34A" stroke-width="2.5" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>${pts.map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="#101110" stroke="#B6F34A" stroke-width="2" vector-effect="non-scaling-stroke"/>`).join('')}</svg>`;
  };

  P.profile = () => {
    const s = S(), u = s.user, lv = W.Store.level(), st = W.Store.stats();
    const recent = s.history.slice(0, 6);
    const trend = s.history.filter((m) => m.score != null).slice(0, 20).reverse().map((m) => m.score);
    return {
      title: 'My Profile',
      html: `
        <section class="prof-hero" style="--h:${u.hue}">
          <div class="prof-banner"></div>
          <div class="prof-main">
            ${W.avatar(u.name, 112, u.hue)}
            <div class="prof-id">
              <h1>${W.esc(u.name)} <span class="pill lime">Level ${lv.lvl}</span></h1>
              <div class="meta"><span>${W.tierBadge(u.rating)}</span><span>${icon('chart', 14)} ${W.fmt(u.rating)} rating</span><span>${icon('globe', 14)} Global #${W.fmt(W.Store.globalRank())}</span><span>${icon('calendar', 14)} Joined ${new Date(u.joined).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}</span></div>
              <div class="xp"><div class="t-row"><span>XP progress</span><span><b>${W.fmt(lv.xp - lv.cur)}</b> / ${W.fmt(lv.next - lv.cur)}</span></div><div class="progress"><i style="width:${lv.pct * 100}%"></i></div></div>
            </div>
            <div style="display:flex;gap:10px;padding-bottom:4px"><button class="btn btn-ghost" data-edit>${icon('settings', 16)}Edit profile</button><a class="btn btn-primary" href="#/quick">${icon('zap', 16)}Play</a></div>
          </div>
        </section>
        <div class="prof-grid">
          <div style="display:flex;flex-direction:column;gap:18px">
            <div class="kpis">
              <div class="card kpi"><small>Matches played</small><b>${W.fmt(st.matches)}</b></div>
              <div class="card kpi"><small>Win rate</small><b>${st.wins + st.losses ? Math.round(st.winRate * 100) + '%' : '—'}</b></div>
              <div class="card kpi"><small>Net points</small><b>${W.delta(st.net)}</b></div>
              <div class="card kpi"><small>Best win streak</small><b>${st.bestStreak}</b></div>
            </div>
            <div class="card card-pad"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px"><h3 style="font-size:16px">Score trend</h3><span class="muted" style="font-size:12px">Last ${trend.length} scored matches</span></div>${spark(trend)}</div>
            <div class="card table-wrap"><table class="table"><thead><tr><th>Game</th><th>Played</th><th>Win rate</th><th>Average</th><th class="t-right">Personal best</th></tr></thead><tbody>
              ${W.PLAYABLE.map((g) => { const gs = W.Store.gameStats(g.id); return `<tr data-href="#/play/${g.id}" style="cursor:pointer"><td><div class="player-cell"><span class="ch-game-ic" style="--c:${W.CATS[g.cat].color};width:32px;height:32px;border-radius:9px">${icon(g.icon, 16)}</span>${g.name}</div></td><td class="mono">${gs.played}</td><td class="mono">${gs.comp ? Math.round(gs.winRate * 100) + '%' : '—'}</td><td class="mono">${gs.avg || '—'}</td><td class="t-right mono"><b class="${gs.best ? 'lime' : 'dim'}">${gs.best || '—'}</b></td></tr>`; }).join('')}
            </tbody></table></div>
            <div class="card"><div style="display:flex;justify-content:space-between;align-items:center;padding:18px 18px 4px"><h3 style="font-size:16px">Recent matches</h3><a class="link" href="#/history">Full history${icon('chevronRight', 14)}</a></div>
              ${recent.length ? `<div class="table-wrap"><table class="table"><tbody>${recent.map(W.historyRow).join('')}</tbody></table></div>` : `<div class="empty">${icon('history', 36)}<h3>No matches yet</h3><p>Your match results will appear here.</p><a class="btn btn-primary" href="#/quick">Find a match</a></div>`}
            </div>
          </div>
          <div class="side-stack">
            <div class="card side-card"><h4>${icon('wallet', 16)}Wallet</h4>
              <div style="font-family:var(--display);font-size:30px;font-weight:700;display:flex;align-items:center;gap:10px"><span class="coin" style="width:22px;height:22px"></span>${W.fmt(u.balance)}</div>
              <p class="muted" style="font-size:12px;margin:4px 0 14px">Virtual competition points · no cash value</p>
              ${s.tx.slice(0, 5).map((t) => `<div class="kv"><span>${W.esc(t.reason)}</span>${W.delta(t.delta)}</div>`).join('') || '<p class="dim" style="font-size:13px">No transactions yet.</p>'}
            </div>
            <div class="card side-card"><h4>${icon('medal', 16)}Achievements <span class="muted" style="margin-left:auto;font-weight:500;font-size:12px">${ACHIEVEMENTS.filter((a) => a.test(s)).length}/${ACHIEVEMENTS.length}</span></h4>
              <div class="ach-grid">${ACHIEVEMENTS.map((a) => { const ok = a.test(s); return `<div class="ach ${ok ? '' : 'locked'}" title="${a.desc}"><div class="ach-ic">${icon(ok ? a.icon : 'lock', 18)}</div><b>${a.name}</b><small>${a.desc}</small></div>`; }).join('')}</div>
            </div>
          </div>
        </div>`,
      mount(root) { root.querySelector('[data-edit]').onclick = () => W.openSettings(); },
    };
  };

  /* ======================= MATCH HISTORY ======================= */
  P.history = () => {
    const st = { game: 'all', result: 'all', mode: 'all' };
    const render = (root) => {
      const h = S().history.filter((m) => (st.game === 'all' || m.game === st.game) && (st.result === 'all' || m.result === st.result || (st.result === 'loss' && m.result === 'forfeit')) && (st.mode === 'all' || m.mode === st.mode));
      root.querySelector('[data-rows]').innerHTML = h.length
        ? `<div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>Game</th><th>Mode</th><th>Opponent</th><th>Score</th><th>Result</th><th class="t-right">Points</th></tr></thead><tbody>${h.map(W.historyRow).join('')}</tbody></table></div>`
        : `<div class="empty">${icon('history', 40)}<h3>${S().history.length ? 'No matches match these filters' : 'No match history yet'}</h3><p>${S().history.length ? 'Try adjusting the filters above.' : 'Play your first match and it will show up here.'}</p>${S().history.length ? '' : '<a class="btn btn-primary" href="#/quick">Find a match</a>'}</div>`;
    };
    const st2 = W.Store.stats();
    return {
      title: 'Match History',
      html: `
        <div class="page-head"><div><span class="eyebrow">${icon('history', 14)}Your record</span><h1 style="margin-top:8px">Match history</h1><p>Every match, challenge and tournament attempt you have played on WAGER.</p></div></div>
        <div class="kpis" style="margin-bottom:18px">
          <div class="card kpi"><small>Total matches</small><b>${W.fmt(st2.matches)}</b></div>
          <div class="card kpi"><small>Wins</small><b class="lime">${st2.wins}</b></div>
          <div class="card kpi"><small>Losses</small><b class="red">${st2.losses}</b></div>
          <div class="card kpi"><small>Net points</small><b>${W.delta(st2.net)}</b></div>
        </div>
        <div class="lib-tools">
          <select class="select" data-f="game"><option value="all">All games</option>${W.PLAYABLE.map((g) => `<option value="${g.id}">${g.name}</option>`).join('')}</select>
          <select class="select" data-f="mode"><option value="all">All modes</option><option value="ranked">Ranked</option><option value="challenge">Challenge</option><option value="tournament">Tournament</option><option value="practice">Practice</option></select>
          <div class="seg" data-res><button data-r="all" class="on">All</button><button data-r="win">Wins</button><button data-r="loss">Losses</button><button data-r="draw">Draws</button></div>
        </div>
        <div class="card" data-rows></div>`,
      mount(root) {
        render(root);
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

  /* ======================= TOURNAMENTS ======================= */
  P.tournaments = () => {
    const st = { filter: 'all' };
    const flagship = W.TOURNAMENTS.find((t) => t.flagship);
    const render = (root) => {
      const list = W.TOURNAMENTS.filter((t) => st.filter === 'all' || W.tStatus(t) === st.filter || (st.filter === 'mine' && S().tournaments[t.id]));
      root.querySelector('[data-list]').innerHTML = list.length ? list.map(W.tournamentCard).join('') : `<div class="empty" style="grid-column:1/-1">${icon('trophy', 40)}<h3>Nothing here yet</h3><p>${st.filter === 'mine' ? 'Register for a tournament to see it here.' : 'Check back soon.'}</p></div>`;
      root.querySelectorAll('[data-filter]').forEach((b) => b.classList.toggle('on', b.dataset.filter === st.filter));
    };
    const fs = W.tStatus(flagship);
    const c = W.splitTime(flagship.end - Date.now());
    return {
      title: 'Tournaments',
      html: `
        <div class="page-head"><div><span class="eyebrow">${icon('trophy', 14)}Weekly competitions</span><h1 style="margin-top:8px">Tournaments</h1><p>Pay a points entry, post your best score across limited attempts, and finish high in the standings to share the prize pool.</p></div></div>
        <section class="td-hero" data-href="#/tournaments/${flagship.id}" style="cursor:pointer">
          <div class="bg">${W.art(W.game(flagship.game), { key: 'flag' })}</div>
          <div class="td-content">
            <div><span class="pill red live">${fs === 'live' ? 'Live now' : 'Featured'}</span> <span class="pill gold">${icon('star', 12)}Flagship</span>
              <h1>${flagship.name}</h1><p class="muted" style="max-width:520px">${flagship.desc}</p>
              <div style="display:flex;gap:26px;margin-top:16px;flex-wrap:wrap">
                <div><span class="label">Prize pool</span><div style="font-family:var(--display);font-size:26px;font-weight:700;color:var(--gold2);display:flex;align-items:center;gap:8px"><span class="coin"></span>${W.fmt(flagship.prize)}</div></div>
                <div><span class="label">Players</span><div style="font-family:var(--display);font-size:26px;font-weight:700">${W.fmt(flagship.players)}</div></div>
                <div><span class="label">Entry</span><div style="font-family:var(--display);font-size:26px;font-weight:700">${W.fmt(flagship.entry)}</div></div>
              </div>
            </div>
            <div style="display:flex;flex-direction:column;gap:12px;align-items:flex-end"><span class="label">Ends in</span>
              <div class="td-clock" data-clock="${flagship.end}"><div><b>${c.d}</b><small>Days</small></div><div><b>${c.h}</b><small>Hrs</small></div><div><b>${c.m}</b><small>Min</small></div><div><b>${c.s}</b><small>Sec</small></div></div>
              <span class="btn btn-gold">${S().tournaments[flagship.id] ? 'View standings' : 'Register now'}${icon('arrowRight', 16)}</span>
            </div>
          </div>
        </section>
        <div class="tabs" style="margin-top:26px"><button data-filter="all">All</button><button data-filter="live">${icon('zap', 15)}Live</button><button data-filter="upcoming">${icon('calendar', 15)}Upcoming</button><button data-filter="completed">${icon('check', 15)}Completed</button><button data-filter="mine">${icon('user', 15)}My tournaments</button></div>
        <div class="t-grid" data-list></div>`,
      mount(root) {
        render(root);
        root.addEventListener('click', (e) => { const b = e.target.closest('[data-filter]'); if (b) { st.filter = b.dataset.filter; render(root); } });
      },
    };
  };

  P.tournament = (params) => {
    const t = W.tournament(params.id);
    if (!t) return P.notFound();
    const g = W.game(t.game);
    const status = W.tStatus(t);
    const render = (root) => {
      const mine = S().tournaments[t.id];
      const u = S().user;
      let standings = W.tStandings(t);
      const myBest = mine && mine.scores.length ? Math.max(...mine.scores) : null;
      if (myBest != null) standings = standings.concat([{ id: 'me', name: u.name, hue: u.hue, country: u.country, score: myBest, me: true }]).sort((a, b) => b.score - a.score);
      const meIdx = standings.findIndex((r) => r.me);
      let meRank = meIdx + 1;
      if (meIdx >= 25) meRank = 25 + Math.round(((standings[24].score - myBest) / standings[24].score) * t.players * 1.6) + 1;
      const rowsHtml = standings.slice(0, 25).map((r, i) => `<tr class="${r.me ? 'me' : ''}"><td><span class="rank-n">${i + 1}</span></td><td><div class="player-cell">${W.avatar(r.name, 30, r.hue)}${W.esc(r.name)}${r.me ? ' <span class="pill lime" style="height:20px">You</span>' : ''}<span class="cc">${r.country}</span></div></td><td class="t-right mono"><b>${r.score}</b></td><td class="t-right mono">${i < 3 ? W.pts(Math.round(t.prize * W.PRIZE_SPLIT[i][1])) : i < 10 ? W.pts(Math.round((t.prize * 0.2) / 7)) : W.pts(Math.round((t.prize * 0.2) / 90))}</td></tr>`).join('')
        + (meIdx >= 25 ? `<tr><td colspan="4" class="muted" style="text-align:center;padding:8px">· · ·</td></tr><tr class="me"><td><span class="rank-n">${W.fmt(meRank)}</span></td><td><div class="player-cell">${W.avatar(u.name, 30, u.hue)}${W.esc(u.name)} <span class="pill lime" style="height:20px">You</span></div></td><td class="t-right mono"><b>${myBest}</b></td><td class="t-right mono">${meRank <= 100 ? W.pts(Math.round((t.prize * 0.2) / 90)) : '<span class="dim">—</span>'}</td></tr>` : '');
      root.querySelector('[data-standings]').innerHTML = rowsHtml;
      const left = mine ? t.attempts - mine.scores.length : t.attempts;
      let action;
      if (status === 'completed') action = `<div class="lobby-note">${icon('info', 16)}This tournament has ended. Winner: <b style="color:#fff">${(W.player(t.winner) || W.PLAYERS[0]).name}</b></div>`;
      else if (t.locked) action = `<button class="btn btn-ghost btn-block" disabled>${icon('lock', 16)}Registration opens soon</button>`;
      else if (!mine) action = `<button class="btn btn-gold btn-lg btn-block" data-register>${icon('trophy', 18)}Register · ${W.fmt(t.entry)} pts</button><p class="hint" style="text-align:center;margin-top:8px">Entry is deducted from your virtual points balance.</p>`;
      else if (status === 'upcoming') action = `<div class="lobby-note">${icon('check', 16)}You're registered. Attempts unlock when the tournament starts.</div>`;
      else if (left > 0) action = `<a class="btn btn-primary btn-lg btn-block" href="#/play/${t.game}?tournament=${t.id}">${icon('play', 16)}Play attempt ${mine.scores.length + 1} of ${t.attempts}</a>`;
      else action = `<div class="lobby-note">${icon('check', 16)}All attempts used. Your best score is locked in.</div>`;
      root.querySelector('[data-action]').innerHTML = `
        ${mine ? `<div class="kv"><span>Your best</span><b class="lime">${myBest ?? '—'}</b></div><div class="kv"><span>Current rank</span><b>${myBest != null ? '#' + W.fmt(meRank) : '—'}</b></div><div class="kv"><span>Attempts left</span><b>${left} / ${t.attempts}</b></div>` : ''}
        <div style="margin-top:14px">${action}</div>`;
    };
    const tl = status === 'upcoming' ? t.start : t.end, c = W.splitTime(tl - Date.now());
    return {
      title: t.name,
      html: `
        <a class="back" href="#/tournaments">${icon('arrowLeft', 15)}All tournaments</a>
        <section class="td-hero">
          <div class="bg">${W.art(g, { key: 'td' })}</div>
          <div class="td-content">
            <div>${status === 'live' ? '<span class="pill red live">Live</span>' : status === 'upcoming' ? '<span class="pill blue">Upcoming</span>' : '<span class="pill">Completed</span>'} ${W.catPill(g.cat)}
              <h1>${t.name}</h1><p class="muted" style="max-width:560px">${t.edition} · ${g.name} · ${t.attempts} attempt${t.attempts > 1 ? 's' : ''}, best score counts</p></div>
            ${status !== 'completed' ? `<div><span class="label" style="display:block;margin-bottom:8px">${status === 'live' ? 'Ends in' : 'Starts in'}</span><div class="td-clock" data-clock="${tl}"><div><b>${c.d}</b><small>Days</small></div><div><b>${c.h}</b><small>Hrs</small></div><div><b>${c.m}</b><small>Min</small></div><div><b>${c.s}</b><small>Sec</small></div></div></div>` : ''}
          </div>
        </section>
        <div class="td-grid">
          <div class="card"><div style="padding:18px 18px 6px;display:flex;justify-content:space-between;align-items:center"><h3 style="font-size:16px">Standings</h3><span class="muted" style="font-size:12px">${W.fmt(t.players)} players · top 25 shown</span></div>
            <div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>Player</th><th class="t-right">Best score</th><th class="t-right">Prize</th></tr></thead><tbody data-standings></tbody></table></div></div>
          <div class="side-stack">
            <div class="card side-card"><h4>${icon('trophy', 16)}Prize pool</h4>
              <div style="font-family:var(--display);font-size:30px;font-weight:700;color:var(--gold2);display:flex;align-items:center;gap:10px;margin-bottom:10px"><span class="coin" style="width:22px;height:22px"></span>${W.fmt(t.prize)}</div>
              ${W.PRIZE_SPLIT.map(([l, p]) => `<div class="prize-row"><span class="muted">${l}</span><b>${Math.round(p * 100)}%${l.includes('–') ? ' split' : ''} · ${W.compact(t.prize * p)}</b></div>`).join('')}
              <div data-action style="margin-top:12px"></div>
            </div>
            <div class="card side-card"><h4>${icon('info', 16)}About</h4><p class="muted" style="font-size:13px;margin-bottom:12px">${t.desc}</p>
              <div class="kv"><span>Game</span><b>${g.name}</b></div><div class="kv"><span>Entry</span><b>${W.pts(t.entry)}</b></div><div class="kv"><span>Players</span><b>${W.fmt(t.players)} / ${W.fmt(t.max)}</b></div><div class="kv"><span>Format</span><b>Best of ${t.attempts} attempts</b></div>
            </div>
          </div>
        </div>`,
      mount(root) {
        render(root);
        root.addEventListener('click', async (e) => {
          if (!e.target.closest('[data-register]')) return;
          if (!W.Store.canAfford(t.entry)) return W.toast('Not enough points for this entry.', 'error');
          const ok = await W.confirm('Register for ' + t.name + '?', `${W.fmt(t.entry)} virtual points will be deducted from your balance. You'll get ${t.attempts} attempts — your best score counts.`, 'Register');
          if (!ok) return;
          W.Store.balance(-t.entry, 'Entry: ' + t.name);
          S().tournaments[t.id] = { scores: [], ts: Date.now() };
          W.Store.save();
          W.Store.notify(`You registered for <b>${t.name}</b>. Good luck!`, 'trophy');
          W.toast(`Registered for <b>${t.name}</b>`, 'gold', 'trophy');
          render(root);
        });
      },
    };
  };

  P.notFound = () => ({
    title: 'Not found',
    html: `<div class="empty" style="padding:120px 20px">${icon('search', 48)}<h3>Page not found</h3><p>The page you are looking for doesn't exist.</p><a class="btn btn-primary" href="#/">Back to home</a></div>`,
  });
})(window.W);
