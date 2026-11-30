/* WAGER — core utilities, icons, shared UI components */
(function () {
  const W = (window.W = {});

  W.$ = (s, r = document) => r.querySelector(s);
  W.$$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  W.hash = (s) => {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  };
  W.rng = (seed) => {
    let a = typeof seed === 'string' ? W.hash(seed) : seed >>> 0;
    return () => {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  W.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  W.rand = (a, b) => a + Math.random() * (b - a);
  W.randInt = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
  W.pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  W.shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  W.fmt = (n) => Math.round(n).toLocaleString('en-US');
  W.compact = (n) => {
    const a = Math.abs(n);
    if (a >= 1e6) return (n / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M';
    if (a >= 1e3) return (n / 1e3).toFixed(a >= 1e5 ? 0 : 1).replace(/\.0$/, '') + 'K';
    return String(Math.round(n));
  };
  W.esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  W.timeAgo = (ts) => {
    const s = Math.floor((Date.now() - ts) / 1000);
    if (s < 45) return 'just now';
    const m = Math.floor(s / 60); if (m < 60) return Math.max(1, m) + 'm ago';
    const h = Math.floor(m / 60); if (h < 24) return h + 'h ago';
    const d = Math.floor(h / 24); return d + 'd ago';
  };
  W.duration = (ms) => {
    if (ms <= 0) return '0s';
    const s = Math.floor(ms / 1000);
    const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    if (d) return `${d}d ${h}h`;
    if (h) return `${h}h ${m}m`;
    if (m) return `${m}m ${String(sec).padStart(2, '0')}s`;
    return `${sec}s`;
  };
  W.splitTime = (ms) => {
    const s = Math.max(0, Math.floor(ms / 1000));
    return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
  };
  W.fmtDate = (ts) => {
    const d = new Date(ts);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ' · ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  };

  /* ---------- Event bus ---------- */
  const listeners = {};
  W.on = (ev, fn) => { (listeners[ev] = listeners[ev] || new Set()).add(fn); return () => listeners[ev].delete(fn); };
  W.emit = (ev, data) => (listeners[ev] || []).forEach((fn) => { try { fn(data); } catch (e) { console.error(e); } });

  /* ---------- Icons (24px stroke set) ---------- */
  const I = {
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    zap: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
    swords: '<path d="M14.5 17.5 3 6V3h3l11.5 11.5"/><path d="m13 19 6-6"/><path d="m16 16 4 4"/><path d="m19 21 2-2"/><path d="M14.5 6.5 18 3h3v3l-3.5 3.5"/><path d="m5 14 4 4"/><path d="m7 17-3 3"/><path d="m3 19 2 2"/>',
    trophy: '<path d="M8 21h8"/><path d="M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3"/><path d="M7 5H4v2a3 3 0 0 0 3 3"/>',
    chart: '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    users: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0"/><path d="M16 4a4 4 0 0 1 0 8"/><path d="M22 21a7 7 0 0 0-4-6.3"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    play: '<path d="M7 4.5v15l12.5-7.5z" fill="currentColor"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    brain: '<path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 3 3 2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z"/><path d="M15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-3 3 2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/>',
    calculator: '<rect x="5" y="2" width="14" height="20" rx="2.5"/><path d="M8.5 6h7M8.5 11h.01M12 11h.01M15.5 11h.01M8.5 14.5h.01M12 14.5h.01M15.5 14.5h.01M8.5 18h.01M12 18h.01M15.5 18h.01"/>',
    keyboard: '<rect x="2" y="6" width="20" height="12" rx="2.5"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
    shapes: '<circle cx="7" cy="7" r="3.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><path d="m7 13.5 4 7H3z"/><circle cx="17" cy="17" r="3.5"/>',
    crown: '<path d="M3 7.5 7.5 11 12 4l4.5 7L21 7.5 19 19H5z"/><path d="M5 22h14"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    flame: '<path d="M12 22c4 0 7-3 7-7 0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-3 2-5 5-5 8 0 4 3 7 7 7z"/>',
    chevronRight: '<path d="m9 6 6 6-6 6"/>',
    chevronDown: '<path d="m6 9 6 6 6-6"/>',
    arrowLeft: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
    arrowRight: '<path d="M5 12h14M12 5l7 7-7 7"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
    timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    trending: '<path d="m3 17 6-6 4 4 8-8"/><path d="M14 7h7v7"/>',
    sparkle: '<path d="M12 3c.5 4.5 2.5 6.5 7 7-4.5.5-6.5 2.5-7 7-.5-4.5-2.5-6.5-7-7 4.5-.5 6.5-2.5 7-7z"/>',
    gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
    shuffle: '<path d="M16 3h5v5"/><path d="M4 20 21 3"/><path d="M21 16v5h-5"/><path d="m15 15 6 6"/><path d="M4 4l5 5"/>',
    heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21.2l8.8-8.8a5.5 5.5 0 0 0 0-7.8z" fill="currentColor"/>',
    medal: '<circle cx="12" cy="15" r="6"/><path d="M8.5 10 6 2h4l2 5 2-5h4l-2.5 8"/><path d="m12 12.5.9 1.8 2 .3-1.4 1.4.3 2-1.8-.9-1.8.9.3-2-1.4-1.4 2-.3z"/>',
    rocket: '<path d="M4.5 16.5c-1.5 1.3-2 5-2 5s3.7-.5 5-2c.7-.8.7-2.1-.1-2.9a2.2 2.2 0 0 0-2.9-.1z"/><path d="M12 15l-3-3a22 22 0 0 1 2-3.9A12.9 12.9 0 0 1 22 2c0 2.7-.8 7.5-6 11a22.4 22.4 0 0 1-4 2z"/><path d="M9 12H4s.6-3 2-4c1.6-1.1 5 0 5 0M12 15v5s3-.6 4-2c1.1-1.6 0-5 0-5"/>',
    filter: '<path d="M3 5h18M6 12h12M10 19h4"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
    volume: '<path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
    wallet: '<path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
    cards: '<rect x="2" y="6" width="13" height="16" rx="2"/><path d="M8 2h11a2 2 0 0 1 2 2v13"/>',
    puzzle: '<path d="M10 3h4v2.5a1.5 1.5 0 0 0 3 0V3h2a2 2 0 0 1 2 2v4h-2.5a1.5 1.5 0 0 0 0 3H21v7a2 2 0 0 1-2 2h-4v-2.5a1.5 1.5 0 0 0-3 0V21H5a2 2 0 0 1-2-2v-5h2.5a1.5 1.5 0 0 0 0-3H3V5a2 2 0 0 1 2-2z"/>',
    bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>',
    type: '<path d="M4 7V4h16v3M9 20h6M12 4v16"/>',
    grid3: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',
    palette: '<circle cx="13.5" cy="6.5" r="1"/><circle cx="17.5" cy="10.5" r="1"/><circle cx="8.5" cy="7.5" r="1"/><circle cx="6.5" cy="12.5" r="1"/><path d="M12 2a10 10 0 0 0 0 20c1 0 1.6-.8 1.6-1.7 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.9.8-1.7 1.7-1.7H16a6 6 0 0 0 6-6c0-4.9-4.5-8.4-10-8.4z"/>',
  };
  W.ICONS = I;
  W.icon = (name, size = 18, cls = '') =>
    `<svg class="ic ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[name] || ''}</svg>`;

  W.logo = (size = 20) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M2.5 5h3.6l2.6 9.2L11.3 5h1.4l2.6 9.2L17.9 5h3.6l-4.6 14h-2.6L12 10.4 9.7 19H7.1z" fill="#101110"/></svg>`;

  /* ---------- Small components ---------- */
  W.avatar = (name, size = 36, hue, url) => {
    const h = hue ?? W.hash(String(name)) % 360;
    const ini = String(name || '?').replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || '?';
    const span = `<span class="avatar" style="--s:${size}px;--h:${h}">${W.esc(ini)}</span>`;
    if (url && /^https:\/\//.test(url)) {
      return `<img class="avatar" style="--s:${size}px;--h:${h}" src="${W.esc(url)}" alt="" referrerpolicy="no-referrer" loading="lazy" data-fallback="${W.esc(ini)}">`;
    }
    return span;
  };
  W.userAvatar = (u, size = 36) => (u ? W.avatar(u.username, size, u.avatar_hue, u.avatar_url) : W.avatar('?', size, 0));
  // Replace broken profile images with initials
  document.addEventListener('error', (e) => {
    const img = e.target;
    if (img && img.tagName === 'IMG' && img.classList.contains('avatar') && img.dataset.fallback != null) {
      const span = document.createElement('span');
      span.className = 'avatar';
      span.style.cssText = img.style.cssText;
      span.textContent = img.dataset.fallback;
      img.replaceWith(span);
    }
  }, true);
  W.pts = (n, cls = '') => `<span class="pts ${cls}"><span class="coin"></span>${W.fmt(n)}</span>`;
  W.delta = (n, suffix = '') => {
    const c = n > 0 ? 'delta-pos' : n < 0 ? 'delta-neg' : 'delta-zero';
    return `<span class="${c}">${n > 0 ? '+' : n < 0 ? '−' : ''}${W.fmt(Math.abs(n))}${suffix}</span>`;
  };
  W.DIFF = ['', 'Easy', 'Medium', 'Hard'];
  W.diff = (lvl, label = true) =>
    `<span class="diff-wrap"><span class="diff d${lvl}"><i></i><i></i><i></i></span>${label ? W.DIFF[lvl] : ''}</span>`;
  W.catPill = (cat, extra = '') => {
    const c = W.CATS[cat];
    return `<span class="pill cat ${extra}" style="--c:${c.color}">${W.icon(c.icon, 12)}${cat}</span>`;
  };
  W.tier = (rating) => {
    const tiers = [
      [1100, 'Bronze', '#D4955E'], [1300, 'Silver', '#CFD6CF'], [1500, 'Gold', '#E2C77E'],
      [1700, 'Platinum', '#7DD3C0'], [1900, 'Diamond', '#7FB8FF'], [Infinity, 'Elite', '#B6F34A'],
    ];
    const t = tiers.find((x) => rating < x[0]);
    return { name: t[1], color: t[2] };
  };
  W.tierBadge = (rating) => { const t = W.tier(rating); return `<span class="tier" style="--tc:${t.color}">${t.name}</span>`; };

  /* ---------- Toasts ---------- */
  W.toast = (msg, type = 'info', iconName) => {
    const box = document.getElementById('toasts');
    if (!box) return;
    const ic = iconName || { success: 'check', error: 'x', gold: 'trophy', info: 'info' }[type] || 'info';
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerHTML = `<span class="t-ic">${W.icon(ic, 16)}</span><div>${msg}</div>`;
    box.appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 320); }, 3600);
  };

  /* ---------- Modal ---------- */
  W.modal = (html, { wide = false, onMount, dismissible = true } = {}) => {
    const bd = document.createElement('div');
    bd.className = 'modal-bd';
    bd.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">${dismissible ? `<button class="modal-x" data-close aria-label="Close">${W.icon('x', 18)}</button>` : ''}${html}</div>`;
    document.body.appendChild(bd);
    requestAnimationFrame(() => bd.classList.add('in'));
    const onKey = (e) => { if (e.key === 'Escape' && dismissible) close(); };
    function close() {
      bd.classList.remove('in');
      document.removeEventListener('keydown', onKey);
      setTimeout(() => bd.remove(), 220);
    }
    document.addEventListener('keydown', onKey);
    bd.addEventListener('click', (e) => {
      if ((e.target === bd && dismissible) || e.target.closest('[data-close]')) close();
    });
    if (onMount) onMount(bd.querySelector('.modal'), close);
    return close;
  };

  W.confirm = (title, body, okLabel = 'Confirm', danger = false) =>
    new Promise((resolve) => {
      let done = false;
      W.modal(
        `<h2>${title}</h2><p class="m-sub">${body}</p>
         <div class="m-actions"><button class="btn btn-ghost" data-close>Cancel</button><button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-ok>${okLabel}</button></div>`,
        {
          onMount: (m, close) => {
            m.querySelector('[data-ok]').onclick = () => { done = true; resolve(true); close(); };
            m.closest('.modal-bd').addEventListener('click', (e) => {
              if (!done && (e.target.classList.contains('modal-bd') || e.target.closest('[data-close]'))) resolve(false);
            });
          },
        }
      );
    });

  /* ---------- Sound ---------- */
  let actx;
  W.beep = (f = 660, d = 0.08, type = 'sine', vol = 0.05) => {
    if (W.Settings && !W.Settings.get().sound) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(vol, actx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + d);
      o.connect(g); g.connect(actx.destination);
      o.start(); o.stop(actx.currentTime + d + 0.02);
    } catch (e) { /* audio unavailable */ }
  };

  /* ---------- Count-up animation ---------- */
  W.countUp = (el, to, dur = 1100) => {
    if (!el) return;
    const start = performance.now();
    const step = (t) => {
      const p = Math.min(1, (t - start) / dur);
      const e = 1 - Math.pow(1 - p, 3);
      el.textContent = W.fmt(to * e);
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  W.confetti = (host) => {
    const box = document.createElement('div');
    box.className = 'confetti';
    const colors = ['#B6F34A', '#E2C77E', '#ffffff', '#7FB8FF', '#A78BFA'];
    for (let i = 0; i < 60; i++) {
      const p = document.createElement('i');
      p.style.left = Math.random() * 100 + '%';
      p.style.background = W.pick(colors);
      p.style.animationDuration = W.rand(1.6, 3.2) + 's';
      p.style.animationDelay = W.rand(0, 0.6) + 's';
      p.style.transform = `rotate(${W.randInt(0, 360)}deg)`;
      box.appendChild(p);
    }
    host.appendChild(box);
    setTimeout(() => box.remove(), 4200);
  };
})();
