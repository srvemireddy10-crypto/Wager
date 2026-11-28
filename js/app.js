/* WAGER — app shell, router, top bar, global interactions */
(function (W) {
  const S = () => W.Store.get();
  const icon = W.icon;

  const NAV = [
    { group: 'Play', items: [['home', 'Home', 'home', '#/'], ['games', 'All Games', 'grid', '#/games'], ['quick', 'Quick Match', 'zap', '#/quick']] },
    { group: 'Compete', items: [['challenges', 'Challenges', 'swords', '#/challenges'], ['tournaments', 'Tournaments', 'trophy', '#/tournaments'], ['leaderboards', 'Leaderboards', 'chart', '#/leaderboards']] },
    { group: 'You', items: [['profile', 'My Profile', 'user', '#/profile'], ['history', 'Match History', 'history', '#/history']] },
  ];

  function shell() {
    document.getElementById('app').innerHTML = `
      <div class="shell">
        <aside class="sidebar" aria-label="Main navigation">
          <a class="brand" href="#/"><span class="brand-mark">${W.logo(20)}</span><span class="brand-name">WAGER</span></a>
          <nav class="nav">
            ${NAV.map((grp) => `<div class="nav-label">${grp.group}</div>${grp.items.map(([k, label, ic, href]) => `<a href="${href}" data-nav="${k}">${icon(ic, 19)}<span>${label}</span>${k === 'tournaments' ? '<span class="nav-badge live">Live</span>' : k === 'challenges' ? `<span class="nav-badge" data-nav-ch>${W.openChallenges().length}</span>` : ''}</a>`).join('')}`).join('')}
          </nav>
          <div class="side-promo">
            <span class="pill gold">${icon('trophy', 12)}Weekly</span>
            <h4>Reflex Royale</h4>
            <p>250,000 point prize pool. Three attempts, best score counts.</p>
            <a class="btn btn-gold btn-sm btn-block" href="#/tournaments/t1">Enter tournament</a>
          </div>
          <div class="side-foot">Virtual points only — no real-money wagering, deposits or withdrawals.</div>
        </aside>
        <div class="scrim" data-scrim></div>
        <div class="main">
          <header class="topbar">
            <button class="icon-btn menu-btn" data-menu aria-label="Open menu">${icon('menu', 20)}</button>
            <a class="top-brand" href="#/"><span class="brand-mark">${W.logo(17)}</span><span class="tb-text">WAGER</span></a>
            <div class="search" data-search-wrap>${icon('search', 18)}<input data-gsearch placeholder="Search games, challenges…" aria-label="Search"><kbd>/</kbd></div>
            <div class="top-right">
              <div style="position:relative" data-wallet-wrap>
                <div class="wallet"><button class="bal" data-wallet aria-label="Wallet"><span class="coin"></span><span data-balance>${W.fmt(S().user.balance)}</span><small>PTS</small></button><button class="wallet-add" data-bonus>${icon('gift', 15)}<span>Bonus</span></button></div>
              </div>
              <div style="position:relative"><button class="icon-btn" data-bell aria-label="Notifications">${icon('bell', 19)}<span class="dot" data-unread></span></button></div>
              <button class="icon-btn settings" data-settings aria-label="Settings">${icon('settings', 19)}</button>
              <div style="position:relative"><button class="user-chip" data-user><span data-uav>${W.avatar(S().user.name, 34, S().user.hue)}</span><span class="u-text"><div class="u-name" data-uname>${W.esc(S().user.name)}</div><div class="u-sub" data-ulvl></div></span></button></div>
            </div>
          </header>
          <main class="content" id="view" tabindex="-1"></main>
        </div>
        <nav class="bottom-nav" aria-label="Mobile navigation">
          <a href="#/" data-bnav="home">${icon('home', 20)}Home</a>
          <a href="#/games" data-bnav="games">${icon('grid', 20)}Games</a>
          <a href="#/quick" data-bnav="quick" class="qm"><span class="bn-ic">${icon('zap', 22)}</span>Play</a>
          <a href="#/challenges" data-bnav="challenges">${icon('swords', 20)}Challenges</a>
          <a href="#/profile" data-bnav="profile">${icon('user', 20)}Profile</a>
        </nav>
      </div>`;
    updateTop();
  }

  function updateTop() {
    const s = S(), u = s.user;
    const bal = W.$('[data-balance]');
    if (bal) {
      const prev = +bal.dataset.v || u.balance;
      bal.dataset.v = u.balance;
      if (prev !== u.balance) animateNum(bal, prev, u.balance); else bal.textContent = W.fmt(u.balance);
    }
    const un = W.Store.unread();
    const dot = W.$('[data-unread]');
    if (dot) { dot.textContent = un > 9 ? '9+' : un; dot.style.display = un ? '' : 'none'; }
    const nm = W.$('[data-uname]'); if (nm) nm.textContent = u.name;
    const av = W.$('[data-uav]'); if (av) av.innerHTML = W.avatar(u.name, 34, u.hue);
    const lv = W.$('[data-ulvl]'); if (lv) lv.textContent = `Level ${W.Store.level().lvl} · ${W.fmt(u.rating)}`;
    const ch = W.$('[data-nav-ch]'); if (ch) ch.textContent = W.openChallenges().length;
    const bonus = W.$('[data-bonus]');
    if (bonus) bonus.style.opacity = Date.now() - s.lastBonus > 864e5 ? '1' : '.55';
  }
  function animateNum(el, from, to) {
    const t0 = performance.now(), dur = 700;
    const step = (t) => { const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3); el.textContent = W.fmt(from + (to - from) * e); if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }

  /* ---------- Router ---------- */
  let current = null;
  function parse() {
    const raw = location.hash.replace(/^#\/?/, '');
    const [path, qs] = raw.split('?');
    const parts = path.split('/').filter(Boolean);
    const q = Object.fromEntries(new URLSearchParams(qs || ''));
    let name = parts[0] || 'home', params = {};
    if (name === 'play') params.id = parts[1];
    if (name === 'tournaments' && parts[1]) { name = 'tournament'; params.id = parts[1]; }
    return { name, params, q };
  }
  function route() {
    const { name, params, q } = parse();
    if (current && current.unmount) { try { current.unmount(); } catch (e) { console.error(e); } }
    closePops();
    document.body.classList.remove('nav-open');
    const fn = W.Pages[name] || W.Pages.notFound;
    let page;
    try { page = fn(params, q); } catch (e) { console.error(e); page = W.Pages.notFound(); }
    current = page;
    const view = W.$('#view');
    view.innerHTML = `<div class="page">${page.html}</div>`;
    if (page.mount) { try { page.mount(view.firstElementChild); } catch (e) { console.error(e); } }
    document.title = (page.title && page.title !== 'Home' ? page.title + ' · ' : '') + 'WAGER — Challenge Anyone. Prove Your Skill.';
    const navKey = name === 'tournament' ? 'tournaments' : name === 'play' ? (q.tournament ? 'tournaments' : q.challenge || q.create ? 'challenges' : q.oppName ? 'quick' : 'games') : name;
    W.$$('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === navKey));
    W.$$('[data-bnav]').forEach((a) => a.classList.toggle('active', a.dataset.bnav === navKey));
    window.scrollTo(0, 0);
    tickCountdowns();
  }

  /* ---------- Popovers ---------- */
  function closePops() { W.$$('.pop').forEach((p) => p.remove()); }
  function openPop(anchor, html, cls = '') {
    const existing = anchor.parentElement.querySelector('.pop');
    closePops();
    if (existing) return null;
    const pop = document.createElement('div');
    pop.className = 'pop ' + cls;
    pop.innerHTML = html;
    anchor.parentElement.appendChild(pop);
    return pop;
  }
  function notifPop(btn) {
    const s = S();
    const pop = openPop(btn, `<div class="pop-head"><b>Notifications</b><button class="link" data-readall style="font-size:12px">Mark all read</button></div><div class="pop-list">${s.notifications.length ? s.notifications.map((n) => `<div class="notif ${n.read ? '' : 'unread'}"><span class="n-ic">${icon(n.icon || 'bell', 16)}</span><div>${n.text}<small>${W.timeAgo(n.ts)}</small></div></div>`).join('') : `<div class="empty" style="padding:30px">${icon('bell', 30)}<p style="margin:0">You're all caught up.</p></div>`}</div>`);
    if (!pop) return;
    pop.querySelector('[data-readall]').onclick = () => { s.notifications.forEach((n) => (n.read = true)); W.Store.save(); pop.querySelectorAll('.notif').forEach((n) => n.classList.remove('unread')); };
    setTimeout(() => { s.notifications.forEach((n) => (n.read = true)); W.Store.save(); }, 1500);
  }
  function walletPop(btn) {
    const s = S();
    const ready = Date.now() - s.lastBonus > 864e5;
    const pop = openPop(btn.closest('.wallet'), `
      <div class="pop-head"><b>Wallet</b><span class="pill">Virtual</span></div>
      <div style="padding:16px">
        <div style="font-family:var(--display);font-size:30px;font-weight:700;display:flex;align-items:center;gap:10px"><span class="coin" style="width:22px;height:22px"></span>${W.fmt(s.user.balance)}</div>
        <p class="muted" style="font-size:12px;margin:4px 0 14px">Competition points have no cash value and can't be purchased or withdrawn.</p>
        <button class="btn ${ready ? 'btn-primary' : 'btn-ghost'} btn-block" data-claim ${ready ? '' : 'disabled'}>${icon('gift', 16)}${ready ? 'Claim daily bonus · +500' : 'Next bonus in ' + W.duration(864e5 - (Date.now() - s.lastBonus))}</button>
      </div>
      <div style="border-top:1px solid var(--border);padding:8px 16px 12px">${s.tx.slice(0, 6).map((t) => `<div class="kv"><span>${W.esc(t.reason)}</span>${W.delta(t.delta)}</div>`).join('') || '<p class="dim" style="font-size:13px;padding:8px 0">No transactions yet.</p>'}</div>`);
    if (!pop) return;
    pop.querySelector('[data-claim]').onclick = () => { if (W.Store.claimBonus()) { W.toast('Daily bonus claimed: <b>+500 points</b>', 'gold', 'gift'); W.beep(880, 0.12, 'triangle', 0.05); closePops(); } };
  }
  function userPop(btn) {
    const u = S().user, lv = W.Store.level();
    const pop = openPop(btn, `
      <div style="padding:16px;display:flex;gap:12px;align-items:center;border-bottom:1px solid var(--border)">${W.avatar(u.name, 44, u.hue)}<div style="min-width:0"><b>${W.esc(u.name)}</b><div class="muted" style="font-size:12px">Level ${lv.lvl} · ${W.tierBadge(u.rating)}</div></div></div>
      <div class="menu-list">
        <a href="#/profile">${icon('user', 17)}My profile</a>
        <a href="#/history">${icon('history', 17)}Match history</a>
        <a href="#/challenges?tab=mine">${icon('swords', 17)}My challenges</a>
        <button data-open-settings>${icon('settings', 17)}Settings</button>
      </div>`);
    if (!pop) return;
    pop.style.width = '260px';
    pop.querySelector('[data-open-settings]').onclick = () => { closePops(); W.openSettings(); };
  }
  function searchPop(input) {
    const v = input.value.trim().toLowerCase();
    const wrap = input.parentElement;
    let pop = wrap.querySelector('.pop');
    if (!v) { if (pop) pop.remove(); return; }
    const games = W.GAMES.filter((g) => (g.name + ' ' + g.cat).toLowerCase().includes(v)).slice(0, 5);
    const chs = W.openChallenges().filter((c) => (c.title + ' ' + W.game(c.game).name).toLowerCase().includes(v)).slice(0, 3);
    const html = (games.length || chs.length)
      ? `<div class="pop-list" style="padding:6px">${games.map((g) => `<div class="list-row" data-href="#/play/${g.id}"><span class="lr-thumb">${W.art(g, { key: 's' })}</span><div class="lr-main"><b>${g.name}</b><small>${g.cat}${g.playable ? '' : ' · Coming soon'}</small></div>${icon('chevronRight', 16, 'dim')}</div>`).join('')}${chs.length ? `<div class="nav-label" style="padding:10px 12px 4px">Challenges</div>${chs.map((c) => `<div class="list-row" data-accept="${c.id}"><span class="ch-game-ic" style="--c:${W.CATS[W.game(c.game).cat].color};width:36px;height:36px">${icon(W.game(c.game).icon, 16)}</span><div class="lr-main"><b>${W.esc(c.title)}</b><small>${W.game(c.game).name} · ${W.fmt(c.stake)} pts</small></div></div>`).join('')}` : ''}</div>`
      : `<div class="empty" style="padding:24px">No results for “${W.esc(v)}”</div>`;
    if (!pop) { pop = document.createElement('div'); pop.className = 'pop search-pop'; wrap.appendChild(pop); }
    pop.innerHTML = html;
  }

  /* ---------- Settings & onboarding ---------- */
  const HUES = [95, 150, 200, 260, 320, 20, 45];
  W.openSettings = () => {
    const u = S().user;
    const draft = { name: u.name, hue: u.hue, sound: S().settings.sound };
    W.modal(`
      <h2>Settings</h2><p class="m-sub">Manage your profile and preferences.</p>
      <div style="display:flex;gap:16px;align-items:center;margin-bottom:18px"><span data-prev>${W.avatar(draft.name, 64, draft.hue)}</span><div class="field" style="flex:1"><label for="set-name">Username</label><input id="set-name" class="input" maxlength="18" value="${W.esc(draft.name)}"></div></div>
      <div class="field"><span class="label">Avatar color</span><div class="swatches">${HUES.map((h) => `<button class="swatch ${h === draft.hue ? 'on' : ''}" style="--h:${h}" data-h="${h}" aria-label="Color ${h}"></button>`).join('')}</div></div>
      <div style="margin-top:12px">
        <div class="setting-row"><div><b>Sound effects</b><small>Game beeps and feedback tones</small></div><button class="switch ${draft.sound ? 'on' : ''}" data-sound aria-label="Toggle sound"></button></div>
        <div class="setting-row"><div><b>Reset account</b><small>Clear history and restore 10,000 points</small></div><button class="btn btn-danger btn-sm" data-reset>Reset</button></div>
      </div>
      <div class="m-actions"><button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" data-save>Save changes</button></div>`, {
      onMount(m, close) {
        const nameI = m.querySelector('#set-name');
        const prev = () => (m.querySelector('[data-prev]').innerHTML = W.avatar(nameI.value || '?', 64, draft.hue));
        nameI.oninput = prev;
        m.querySelectorAll('[data-h]').forEach((b) => (b.onclick = () => { draft.hue = +b.dataset.h; m.querySelectorAll('[data-h]').forEach((x) => x.classList.toggle('on', x === b)); prev(); }));
        m.querySelector('[data-sound]').onclick = (e) => { draft.sound = !draft.sound; e.currentTarget.classList.toggle('on', draft.sound); };
        m.querySelector('[data-save]').onclick = () => {
          const n = nameI.value.trim().replace(/[^\w.-]/g, '');
          if (n.length < 3) return W.toast('Username must be 3–18 letters, numbers, . _ or -', 'error');
          Object.assign(S().user, { name: n, hue: draft.hue });
          S().settings.sound = draft.sound;
          W.Store.save(); close(); W.toast('Settings saved.', 'success'); route();
        };
        m.querySelector('[data-reset]').onclick = async () => {
          close();
          const ok = await W.confirm('Reset your account?', 'This permanently clears your match history, challenges and tournament entries, and resets your balance to 10,000 points. This cannot be undone.', 'Reset account', true);
          if (ok) { W.Store.reset(); W.toast('Account reset.', 'info'); location.hash = '#/'; route(); }
        };
      },
    });
  };
  function onboarding() {
    const draft = { hue: 95 };
    W.modal(`
      <div style="text-align:center">
        <div class="brand-mark" style="width:56px;height:56px;border-radius:16px;margin:0 auto 16px">${W.logo(32)}</div>
        <h2>Welcome to WAGER</h2>
        <p class="m-sub">Challenge anyone. Prove your skill. Pick a username to get started — you'll receive <b class="lime">10,000 virtual points</b>.</p>
      </div>
      <div class="field"><label for="ob-name">Username</label><input id="ob-name" class="input" maxlength="18" value="${W.esc(S().user.name)}"></div>
      <div class="field" style="margin-top:16px"><span class="label">Avatar color</span><div class="swatches">${HUES.map((h) => `<button class="swatch ${h === draft.hue ? 'on' : ''}" style="--h:${h}" data-h="${h}" aria-label="Color ${h}"></button>`).join('')}</div></div>
      <div class="lobby-note" style="margin-top:18px">${W.icon('shield', 16)}<span>WAGER uses virtual competition points only. Points have no cash value and cannot be purchased or withdrawn.</span></div>
      <div class="m-actions"><button class="btn btn-primary btn-lg" data-go>${W.icon('play', 16)}Enter the arena</button></div>`, {
      dismissible: false,
      onMount(m, close) {
        const i = m.querySelector('#ob-name');
        setTimeout(() => { i.focus(); i.select(); }, 100);
        m.querySelectorAll('[data-h]').forEach((b) => (b.onclick = () => { draft.hue = +b.dataset.h; m.querySelectorAll('[data-h]').forEach((x) => x.classList.toggle('on', x === b)); }));
        const go = () => {
          const n = i.value.trim().replace(/[^\w.-]/g, '');
          if (n.length < 3) return W.toast('Username must be at least 3 characters.', 'error');
          Object.assign(S().user, { name: n, hue: draft.hue });
          S().onboarded = true;
          W.Store.save(); close(); route();
          W.toast(`Welcome, <b>${W.esc(n)}</b>! 10,000 points added.`, 'gold', 'gift');
        };
        m.querySelector('[data-go]').onclick = go;
        i.onkeydown = (e) => { if (e.key === 'Enter') go(); };
      },
    });
  }

  /* ---------- Countdowns ---------- */
  function tickCountdowns() {
    W.$$('[data-countdown]').forEach((el) => (el.textContent = W.duration(+el.dataset.countdown - Date.now())));
    W.$$('[data-clock]').forEach((el) => {
      const c = W.splitTime(+el.dataset.clock - Date.now());
      const b = el.querySelectorAll('b');
      [c.d, c.h, c.m, c.s].forEach((v, i) => b[i] && (b[i].textContent = String(v).padStart(i ? 2 : 1, '0')));
    });
  }

  /* ---------- Boot ---------- */
  function boot() {
    shell();
    W.on('state', updateTop);

    document.addEventListener('click', (e) => {
      const t = e.target;
      if (t.closest('[data-noop]')) { e.preventDefault(); W.toast('This page is coming soon.', 'info'); return; }
      const acc = t.closest('[data-accept]');
      if (acc) { e.preventDefault(); e.stopPropagation(); closePops(); W.acceptChallenge(acc.dataset.accept); return; }
      const href = t.closest('[data-href]');
      if (href && !t.closest('a,button:not([data-href])')) { closePops(); location.hash = href.dataset.href; return; }
      if (t.closest('[data-menu]')) { document.body.classList.toggle('nav-open'); return; }
      if (t.closest('[data-scrim]')) { document.body.classList.remove('nav-open'); return; }
      if (t.closest('[data-bell]')) return notifPop(t.closest('[data-bell]'));
      if (t.closest('[data-wallet]')) return walletPop(t.closest('[data-wallet]'));
      if (t.closest('[data-bonus]')) {
        if (W.Store.claimBonus()) { W.toast('Daily bonus claimed: <b>+500 points</b>', 'gold', 'gift'); W.beep(880, 0.12, 'triangle', 0.05); }
        else walletPop(W.$('[data-wallet]'));
        return;
      }
      if (t.closest('[data-settings]')) return W.openSettings();
      if (t.closest('[data-user]')) return userPop(t.closest('[data-user]'));
      if (!t.closest('.pop')) closePops();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { const i = W.$('[data-gsearch]'); if (i && i.offsetParent) { e.preventDefault(); i.focus(); } }
      if (e.key === 'Enter' && document.activeElement.matches('[data-href]')) location.hash = document.activeElement.dataset.href;
      if (e.key === 'Escape') { closePops(); document.body.classList.remove('nav-open'); }
    });
    const gs = W.$('[data-gsearch]');
    gs.addEventListener('input', () => searchPop(gs));
    gs.addEventListener('focus', () => searchPop(gs));
    gs.addEventListener('keydown', (e) => { if (e.key === 'Enter' && gs.value.trim()) { location.hash = '#/games?q=' + encodeURIComponent(gs.value.trim()); gs.value = ''; gs.blur(); } });

    window.addEventListener('hashchange', route);
    setInterval(tickCountdowns, 1000);
    setInterval(W.resolveChallenges, 4000);
    setInterval(updateTop, 30000);
    route();
    if (!S().onboarded) onboarding();
  }

  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', boot) : boot();
})(window.W);
