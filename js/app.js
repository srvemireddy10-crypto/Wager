/* WAGER — app shell, router with auth guards, top bar, profile editor, onboarding */
(function (W) {
  const icon = W.icon;
  const me = () => W.Auth.profile;

  const NAV = [
    { group: 'Play', items: [['home', 'Home', 'home', '#/'], ['games', 'All Games', 'grid', '#/games'], ['practice', 'Practice', 'target', '#/practice'], ['quick', 'Quick Match', 'zap', '#/quick']] },
    { group: 'Compete', items: [['challenges', 'Challenges', 'swords', '#/challenges'], ['tournaments', 'Tournaments', 'trophy', '#/tournaments'], ['leaderboards', 'Leaderboards', 'chart', '#/leaderboards']] },
    { group: 'You', items: [['profile', 'My Profile', 'user', '#/profile'], ['history', 'Match History', 'history', '#/history']] },
  ];
  // Routes that need a signed-in user, with the label shown on the sign-in gate.
  const PROTECTED = { quick: 'Quick Match', challenges: 'Challenges', challenge: 'This challenge', profile: 'Your profile', history: 'Match history', play: 'Playing games', match: 'This match' };

  function shell() {
    document.getElementById('app').innerHTML = `
      <div class="shell">
        <aside class="sidebar" aria-label="Main navigation">
          <a class="brand" href="#/"><span class="brand-mark">${W.logo(20)}</span><span class="brand-name">WAGER</span></a>
          <nav class="nav">
            ${NAV.map((grp) => `<div class="nav-label">${grp.group}</div>${grp.items.map(([k, label, ic, href]) => `<a href="${href}" data-nav="${k}">${icon(ic, 19)}<span>${label}</span>${k === 'tournaments' ? '<span class="nav-badge">Soon</span>' : ''}</a>`).join('')}`).join('')}
          </nav>
          <div class="side-promo">
            <span class="pill gold">${icon('shield', 12)}Fair play</span>
            <h4>Every score is verified</h4>
            <p>Content is generated and scored on the server. Results can’t be edited from the browser.</p>
            <a class="btn btn-gold btn-sm btn-block" href="#/fairplay">How it works</a>
          </div>
          <div class="side-foot">Non-transferable virtual points only — no real-money wagering, deposits or withdrawals.<div class="side-legal"><a href="#/privacy">Privacy</a><span>·</span><a href="#/terms">Terms</a><span>·</span><a href="#/fairplay">Fair play</a></div></div>
        </aside>
        <div class="scrim" data-scrim></div>
        <div class="main">
          <header class="topbar">
            <button class="icon-btn menu-btn" data-menu aria-label="Open menu">${icon('menu', 20)}</button>
            <a class="top-brand" href="#/"><span class="brand-mark">${W.logo(17)}</span><span class="tb-text">WAGER</span></a>
            <div class="search" data-search-wrap>${icon('search', 18)}<input data-gsearch placeholder="Search games or players…" aria-label="Search games or players"><kbd>/</kbd></div>
            <div class="top-right" data-top></div>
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
    renderTop();
  }

  function renderTop() {
    const box = W.$('[data-top]');
    if (!box) return;
    const p = me();
    if (!W.configured) { box.innerHTML = `<a class="btn btn-ghost btn-sm" href="#/setup">${icon('settings', 15)}Setup required</a>`; return; }
    if (!W.Auth.signedIn || !p) {
      box.innerHTML = `<button class="btn btn-google" data-signin>${W.googleIcon()}<span>Sign in with Google</span></button>`;
      return;
    }
    box.innerHTML = `
      <div style="position:relative">
        <div class="wallet"><button class="bal" data-wallet aria-label="Points"><span class="coin"></span><span data-balance>${W.fmt(p.points)}</span><small>PTS</small></button><button class="wallet-add ${p.bonus_ready ? '' : 'used'}" data-bonus>${icon('gift', 15)}<span>Bonus</span></button></div>
      </div>
      <div style="position:relative"><button class="icon-btn" data-bell aria-label="Notifications">${icon('bell', 19)}<span class="dot" data-unread style="${p.unread ? '' : 'display:none'}">${p.unread > 9 ? '9+' : p.unread}</span></button></div>
      <button class="icon-btn settings" data-settings aria-label="Settings">${icon('settings', 19)}</button>
      <div style="position:relative"><button class="user-chip" data-user>${W.userAvatar(p, 34)}<span class="u-text"><div class="u-name">${W.esc(p.username)}</div><div class="u-sub">Level ${W.level(p.xp).lvl} · ${W.fmt(p.rating)}</div></span></button></div>`;
  }

  /* ---------- Router ---------- */
  let current = null;
  function parse() {
    const raw = location.hash.replace(/^#\/?/, '');
    const [path, qs] = raw.split('?');
    const parts = path.split('/').filter(Boolean);
    const q = Object.fromEntries(new URLSearchParams(qs || ''));
    let name = parts[0] || 'home';
    const params = {};
    if (name === 'play' || name === 'match' || name === 'challenge') params.id = parts[1];
    if (name === 'u') { name = 'profile'; params.id = parts[1]; }
    if (name === 'tournaments' && parts[1]) name = 'tournaments';
    return { name, params, q };
  }
  function route() {
    const { name, params, q } = parse();
    if (current && current.unmount) { try { current.unmount(); } catch (e) { console.error(e); } }
    closePops();
    document.body.classList.remove('nav-open');
    let page;
    try {
      if (!W.configured && !['games', 'fairplay', 'tournaments', 'privacy', 'terms'].includes(name)) page = W.Pages.setup();
      else if (PROTECTED[name] && !(name === 'profile' && params.id) && !(W.Auth.signedIn && me())) page = W.Pages.gate(PROTECTED[name]);
      else page = (W.Pages[name] || W.Pages.notFound)(params, q);
    } catch (e) { console.error(e); page = W.Pages.notFound(); }
    current = page;
    const view = W.$('#view');
    view.innerHTML = `<div class="page">${page.html}</div>`;
    if (page.mount) {
      try { const r = page.mount(view.firstElementChild); if (r && r.catch) r.catch((e) => console.error(e)); } catch (e) { console.error(e); }
    }
    document.title = (page.title && page.title !== 'Home' ? page.title + ' · ' : '') + 'WAGER — Challenge Anyone. Prove Your Skill.';
    const navKey = name === 'match' ? 'quick' : name === 'play' ? 'practice' : name === 'challenge' ? 'challenges' : name === 'profile' && params.id && params.id !== (me() && me().id) ? 'leaderboards' : name;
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
  async function notifPop(btn) {
    const pop = openPop(btn, `<div class="pop-head"><b>Notifications</b><button class="link" data-readall style="font-size:12px">Mark all read</button></div><div class="pop-list">${W.skeleton(120)}</div>`);
    if (!pop) return;
    let list = [];
    try { list = await W.rpc('get_notifications'); } catch (e) { pop.querySelector('.pop-list').innerHTML = `<div class="empty" style="padding:24px">${W.esc(W.errMsg(e))}</div>`; return; }
    const ICON = { welcome: 'gift', match_result: 'trophy', challenge: 'swords', achievement: 'medal' };
    pop.querySelector('.pop-list').innerHTML = list.length ? list.map((n) => `<${n.link ? `a href="${W.esc(n.link)}"` : 'div'} class="notif ${n.read ? '' : 'unread'}"><span class="n-ic">${icon(ICON[n.kind] || 'bell', 16)}</span><div>${W.esc(n.body)}<small>${W.timeAgo(new Date(n.created_at).getTime())}</small></div></${n.link ? 'a' : 'div'}>`).join('') : `<div class="empty" style="padding:30px">${icon('bell', 30)}<p style="margin:0">You’re all caught up.</p></div>`;
    const markRead = async () => { try { await W.rpc('mark_notifications_read'); } catch (e) { /* ignore */ } if (me()) { me().unread = 0; renderTop(); } };
    pop.querySelector('[data-readall]').onclick = () => { pop.querySelectorAll('.notif').forEach((n) => n.classList.remove('unread')); markRead(); };
    if (list.some((n) => !n.read)) setTimeout(markRead, 1500);
  }
  function walletPop(btn) {
    const p = me();
    const pop = openPop(btn.closest('.wallet'), `
      <div class="pop-head"><b>Points</b><span class="pill">Virtual</span></div>
      <div style="padding:16px">
        <div style="font-family:var(--display);font-size:30px;font-weight:700;display:flex;align-items:center;gap:10px"><span class="coin" style="width:22px;height:22px"></span>${W.fmt(p.points)}</div>
        <p class="muted" style="font-size:12px;margin:4px 0 14px">Non-transferable competition points with no cash value. They can’t be purchased or withdrawn.</p>
        <button class="btn ${p.bonus_ready ? 'btn-primary' : 'btn-ghost'} btn-block" data-claim ${p.bonus_ready ? '' : 'disabled'}>${icon('gift', 16)}${p.bonus_ready ? 'Claim daily bonus · +500' : 'Next bonus in ' + W.duration(864e5 - (Date.now() - new Date(p.last_bonus_at).getTime()))}</button>
        <button class="link" data-txhist style="margin-top:12px;font-size:13px;background:none;border:0;padding:0;cursor:pointer">Points history${icon('chevronRight', 14)}</button>
      </div>`);
    if (pop) {
      pop.querySelector('[data-claim]').onclick = claimBonus;
      pop.querySelector('[data-txhist]').onclick = () => { closePops(); W.openTransactions(); };
    }
  }
  async function claimBonus() {
    const r = await W.rpcSafe('claim_daily_bonus');
    closePops();
    if (!r) return;
    if (r.claimed) { W.toast('Daily bonus claimed: <b>+500 points</b>', 'gold', 'gift'); W.beep(880, 0.12, 'triangle', 0.05); }
    else W.toast('Your next bonus is available in ' + W.duration(new Date(r.next_at) - Date.now()), 'info', 'clock');
    W.Auth.refresh();
  }
  function userPop(btn) {
    const p = me();
    const pop = openPop(btn, `
      <div style="padding:16px;display:flex;gap:12px;align-items:center;border-bottom:1px solid var(--border)">${W.userAvatar(p, 44)}<div style="min-width:0"><b>${W.esc(p.username)}</b><div class="muted" style="font-size:12px">Level ${W.level(p.xp).lvl} · ${W.tierBadge(p.rating)}</div></div></div>
      <div class="menu-list">
        <a href="#/profile">${icon('user', 17)}My profile</a>
        <a href="#/history">${icon('history', 17)}Match history</a>
        <a href="#/challenges?tab=mine">${icon('swords', 17)}My challenges</a>
        <button data-open-settings>${icon('settings', 17)}Edit profile & settings</button>
        <button data-signout>${icon('logout', 17)}Sign out</button>
      </div>`);
    if (!pop) return;
    pop.style.width = '260px';
    pop.querySelector('[data-open-settings]').onclick = () => { closePops(); W.openSettings(); };
    pop.querySelector('[data-signout]').onclick = () => { closePops(); W.Auth.signOut(); };
  }
  // Searches games locally and players (by name or #player number) on the server.
  let searchSeq = 0, searchTimer = null;
  function searchPop(input) {
    const raw = input.value.trim(), v = raw.toLowerCase();
    const wrap = input.parentElement;
    let pop = wrap.querySelector('.pop');
    if (!v) { if (pop) pop.remove(); return; }
    const games = W.GAMES.filter((g) => (g.name + ' ' + g.cat).toLowerCase().includes(v)).slice(0, 5);
    const gameRows = games.map((g) => `<div class="list-row" data-href="#/play/${g.id}"><span class="lr-thumb">${W.art(g, { key: 's' })}</span><div class="lr-main"><b>${g.name}</b><small>${g.cat}${g.playable ? '' : ' · In development'}</small></div>${icon('chevronRight', 16, 'dim')}</div>`).join('');
    const draw = (players, loading) => {
      if (!wrap.querySelector('.pop')) { pop = document.createElement('div'); pop.className = 'pop search-pop'; wrap.appendChild(pop); }
      const playerRows = (players || []).map((u) => `<div class="list-row" data-href="#/u/${u.id}">${W.userAvatar(u, 34)}<div class="lr-main"><b>${W.esc(u.username)}</b><small>${W.playerTag(u.player_no)} · ${W.fmt(u.rating)} rating${u.games_played ? '' : ' · new'}</small></div>${icon('chevronRight', 16, 'dim')}</div>`).join('');
      const body = (gameRows ? `<div class="pop-sec">Games</div>${gameRows}` : '') +
        (playerRows ? `<div class="pop-sec">Players</div>${playerRows}` : loading ? `<div class="pop-sec">Players</div><div class="dim" style="padding:8px 12px;font-size:13px">Searching…</div>` : '');
      pop.innerHTML = body ? `<div class="pop-list" style="padding:6px">${body}</div>` : `<div class="empty" style="padding:24px">No games or players match “${W.esc(raw)}”</div>`;
    };
    const canSearchPlayers = W.configured && raw.length >= 2;
    draw([], canSearchPlayers);
    clearTimeout(searchTimer);
    if (!canSearchPlayers) return;
    const seq = ++searchSeq;
    searchTimer = setTimeout(async () => {
      let players = [];
      try { players = await W.rpc('search_players', { p_q: raw }); } catch (e) { players = []; }
      if (seq === searchSeq && input.value.trim() === raw) draw(players, false);
    }, 220);
  }

  /* ---------- Full points history (virtual, non-transferable) ---------- */
  W.openTransactions = () => {
    const PAGE = 20;
    let offset = 0, total = 0;
    W.modal(`
      <h2>Points history</h2><p class="m-sub">Every change to your virtual points. Points have no cash value and can’t be transferred, bought or withdrawn.</p>
      <div data-txlist>${W.skeleton(200)}</div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px"><small class="dim" data-txcount></small><button class="btn btn-ghost btn-sm" data-txmore style="display:none">Load more</button></div>`, {
      wide: true,
      onMount: (m) => {
        const list = m.querySelector('[data-txlist]'), more = m.querySelector('[data-txmore]');
        let first = true;
        const load = async () => {
          more.disabled = true;
          try {
            const r = await W.rpc('get_transactions', { p_limit: PAGE, p_offset: offset });
            total = r.total;
            const rows = r.rows.map((t) => `<div class="kv tx-row"><span><b>${W.esc(t.reason)}</b><small class="dim">${W.fmtDate(new Date(t.created_at).getTime())}</small></span>${W.delta(t.delta)}</div>`).join('');
            if (first) list.innerHTML = rows || '<p class="dim">No transactions yet.</p>'; else list.insertAdjacentHTML('beforeend', rows);
            first = false;
            offset += r.rows.length;
            m.querySelector('[data-txcount]').textContent = `${offset} of ${total}`;
            more.style.display = offset >= total ? 'none' : '';
          } catch (e) {
            if (first) list.innerHTML = W.emptyState('wallet', 'Couldn’t load points history', W.esc(W.errMsg(e)));
            else W.toast(W.esc(W.errMsg(e)), 'error');
          } finally { more.disabled = false; }
        };
        more.onclick = load;
        load();
      },
    });
  };

  /* ---------- Profile editor (username, picture, country) ---------- */
  const HUES = [95, 150, 200, 260, 320, 20, 45];
  function profileForm(p, draft, title, sub, submitLabel) {
    return `
      <h2>${title}</h2><p class="m-sub">${sub}</p>
      <div style="display:flex;gap:16px;align-items:center;margin-bottom:18px">
        <span data-prev>${W.avatar(draft.username, 72, draft.avatar_hue, draft.avatar_url)}</span>
        <div style="display:flex;flex-direction:column;gap:8px">
          <label class="btn btn-ghost btn-sm" style="cursor:pointer">${icon('plus', 14)}Upload picture<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" data-file hidden></label>
          ${p.google_pic ? `<button class="btn btn-ghost btn-sm" data-usegoogle>${W.googleIcon()}Use Google photo</button>` : ''}
          <button class="btn btn-ghost btn-sm" data-initials>Use initials</button>
        </div>
      </div>
      <div class="field"><label for="set-name">Username</label><input id="set-name" class="input" maxlength="18" value="${W.esc(draft.username)}"><span class="hint">3–18 characters: letters, numbers, . _ or -</span></div>
      <div class="field" style="margin-top:14px"><span class="label">Initials color</span><div class="swatches">${HUES.map((h) => `<button class="swatch ${h === draft.avatar_hue ? 'on' : ''}" style="--h:${h}" data-h="${h}" aria-label="Color ${h}"></button>`).join('')}</div></div>
      <div class="field" style="margin-top:14px"><label for="set-country">Country <span class="dim">(optional — used for country leaderboards)</span></label><select id="set-country" class="select">${W.countryOptions(draft.country || '')}</select></div>
      <div data-extra></div>
      <div class="m-actions"><button class="btn btn-primary btn-block" data-save>${submitLabel}</button></div>`;
  }
  function bindProfileForm(m, close, draft, opts) {
    const nameI = m.querySelector('#set-name');
    const prev = () => (m.querySelector('[data-prev]').innerHTML = W.avatar(nameI.value || '?', 72, draft.avatar_hue, draft.avatar_url));
    nameI.oninput = prev;
    m.querySelectorAll('[data-h]').forEach((b) => (b.onclick = () => { draft.avatar_hue = +b.dataset.h; m.querySelectorAll('[data-h]').forEach((x) => x.classList.toggle('on', x === b)); prev(); }));
    const ug = m.querySelector('[data-usegoogle]'); if (ug) ug.onclick = () => { draft.avatar_url = opts.googlePic; prev(); };
    m.querySelector('[data-initials]').onclick = () => { draft.avatar_url = null; prev(); };
    m.querySelector('[data-file]').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try { W.toast('Uploading…', 'info'); draft.avatar_url = await W.uploadAvatar(f); prev(); W.toast('Picture uploaded — save to apply.', 'success'); }
      catch (err) { W.toast(W.esc(W.errMsg(err)), 'error'); }
    };
    const saveBtn = m.querySelector('[data-save]');
    saveBtn.onclick = async () => {
      const name = nameI.value.trim();
      if (!/^[A-Za-z0-9_.-]{3,18}$/.test(name)) return W.toast('Usernames are 3–18 characters: letters, numbers, . _ or -', 'error');
      saveBtn.disabled = true;
      const patch = { username: name, avatar_hue: draft.avatar_hue, avatar_url: draft.avatar_url || null, country: m.querySelector('#set-country').value || null };
      if (opts.onboarding) patch.onboarded = true;
      const { error } = await W.sb.from('users').update(patch).eq('id', W.Auth.user.id);
      saveBtn.disabled = false;
      if (error) return W.toast(W.esc(W.errMsg(error)), 'error');
      if (opts.extra) opts.extra(m);
      await W.Auth.refresh();
      close();
      W.toast(opts.onboarding ? `Welcome to WAGER, <b>${W.esc(name)}</b>!` : 'Profile saved.', opts.onboarding ? 'gold' : 'success', opts.onboarding ? 'gift' : 'check');
      route();
    };
  }
  const googlePic = () => { const md = (W.Auth.user && W.Auth.user.user_metadata) || {}; return md.avatar_url || md.picture || null; };

  W.openSettings = () => {
    const p = me(); if (!p) return;
    const draft = { username: p.username, avatar_hue: p.avatar_hue, avatar_url: p.avatar_url, country: p.country };
    W.modal(profileForm({ google_pic: googlePic() }, draft, 'Profile & settings', 'Customize how other players see you.', 'Save changes'), {
      onMount(m, close) {
        m.querySelector('[data-extra]').innerHTML = `
          <div style="margin-top:12px">
            <div class="setting-row"><div><b>Sound effects</b><small>Game beeps and feedback tones on this device</small></div><button class="switch ${W.Settings.get().sound ? 'on' : ''}" data-sound aria-label="Toggle sound"></button></div>
            <div class="setting-row"><div><b>Signed in as</b><small>${W.esc(p.email || '')}</small></div><button class="btn btn-ghost btn-sm" data-out>Sign out</button></div>
          </div>`;
        m.querySelector('[data-sound]').onclick = (e) => { W.Settings.set({ sound: !W.Settings.get().sound }); e.currentTarget.classList.toggle('on', W.Settings.get().sound); };
        m.querySelector('[data-out]').onclick = () => { close(); W.Auth.signOut(); };
        bindProfileForm(m, close, draft, { googlePic: googlePic() });
      },
    });
  };

  function onboarding() {
    const p = me();
    const draft = { username: p.username, avatar_hue: p.avatar_hue, avatar_url: p.avatar_url, country: p.country };
    W.modal(`<div style="text-align:center;margin-bottom:6px"><div class="brand-mark" style="width:52px;height:52px;border-radius:15px;margin:0 auto 12px">${W.logo(30)}</div></div>` +
      profileForm({ google_pic: googlePic() }, draft, 'Welcome to WAGER', 'Your account is ready with <b class="lime">10,000 virtual points</b>. Choose how other players will see you.', `${icon('play', 16)}Enter the arena`), {
      dismissible: false,
      onMount(m, close) { bindProfileForm(m, close, draft, { googlePic: googlePic(), onboarding: true }); },
    });
  }

  /* ---------- Countdowns + heartbeat ---------- */
  function tickCountdowns() {
    W.$$('[data-countdown]').forEach((el) => (el.textContent = W.duration(+el.dataset.countdown - Date.now())));
  }
  async function heartbeat() {
    if (!W.Auth.signedIn || !me() || document.hidden) return;
    try {
      const r = await W.rpc('touch');
      const p = me();
      if (p.points !== r.points || p.unread !== r.unread) { p.points = r.points; p.unread = r.unread; renderTop(); }
    } catch (e) { /* offline */ }
  }

  /* ---------- Boot ---------- */
  async function boot() {
    shell();
    W.$('#view').innerHTML = `<div class="page">${W.skeleton(420)}</div>`;
    try { await W.Auth.init(); } catch (e) { console.error(e); W.toast(W.esc(W.errMsg(e)), 'error'); }
    renderTop();
    W.on('profile', renderTop);
    W.on('auth', () => { renderTop(); route(); if (me() && !me().onboarded) onboarding(); });

    document.addEventListener('click', (e) => {
      const t = e.target;
      if (t.closest('[data-signin]')) { e.preventDefault(); W.Auth.signIn(); return; }
      const acc = t.closest('[data-accept]');
      if (acc) { e.preventDefault(); e.stopPropagation(); closePops(); W.acceptChallenge(acc.dataset.accept); return; }
      const href = t.closest('[data-href]');
      if (href && !t.closest('a,button:not([data-href])')) { closePops(); location.hash = href.dataset.href; return; }
      if (t.closest('[data-menu]')) { document.body.classList.toggle('nav-open'); return; }
      if (t.closest('[data-scrim]')) { document.body.classList.remove('nav-open'); return; }
      if (t.closest('[data-bell]')) return notifPop(t.closest('[data-bell]'));
      if (t.closest('[data-wallet]')) return walletPop(t.closest('[data-wallet]'));
      if (t.closest('[data-bonus]')) return me() && me().bonus_ready ? claimBonus() : walletPop(W.$('[data-wallet]'));
      if (t.closest('[data-settings]')) return W.openSettings();
      if (t.closest('[data-user]')) return userPop(t.closest('[data-user]'));
      if (t.closest('.pop a')) { closePops(); return; }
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
    setInterval(heartbeat, 45000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) heartbeat(); });
    route();
    if (me() && !me().onboarded) onboarding();
  }

  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', boot) : boot();
})(window.W);
