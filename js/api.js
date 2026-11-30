/* WAGER — Supabase client, Google authentication, RPC helpers, realtime presence.
   Only the public anon key is used in the browser; every privileged action runs in
   SECURITY DEFINER Postgres functions protected by Row Level Security. */
(function (W) {
  const cfg = window.WAGER_CONFIG || {};
  W.configured = Boolean(cfg.supabaseUrl && cfg.supabaseAnonKey && !/YOUR-/.test(cfg.supabaseUrl + cfg.supabaseAnonKey) && window.supabase);
  W.sb = W.configured
    ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
        auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
        realtime: { params: { eventsPerSecond: 10 } },
      })
    : null;

  /* ---------- Errors ---------- */
  const MESSAGES = {
    not_authenticated: 'Please sign in to continue.',
    rate_limited: 'Too many requests — slow down and try again in a moment.',
    insufficient_points: 'You don’t have enough points for that.',
    invalid_input: 'Some of the details aren’t valid. Please check and try again.',
    game_unavailable: 'That game isn’t available yet.',
    match_not_found: 'Match not found.',
    match_closed: 'This match has already ended.',
    too_early: 'The match hasn’t started yet.',
    already_finished: 'You’ve already finished this match.',
    not_started: 'Start the match first.',
    out_of_order: 'That answer arrived out of order — refresh to resume.',
    too_fast: 'That was faster than humanly possible. Slow down.',
    challenge_not_found: 'Challenge not found.',
    challenge_unavailable: 'This challenge is no longer open.',
    own_challenge: 'You can’t accept your own challenge.',
    too_many_open_challenges: 'You can have at most 5 open challenges.',
    profile_missing: 'Your profile is still being created. Refresh in a moment.',
    profile_not_found: 'Player not found.',
  };
  W.errMsg = (e) => {
    if (!e) return 'Something went wrong.';
    const raw = e.message || e.error_description || String(e);
    if (e.code === '23505' || /duplicate key/.test(raw)) return 'That username is already taken.';
    if (/users_username_format/.test(raw)) return 'Usernames are 3–18 characters: letters, numbers, . _ or -';
    if (/Failed to fetch|NetworkError/.test(raw)) return 'Can’t reach the server. Check your connection.';
    return MESSAGES[raw.trim()] || raw;
  };

  W.rpc = async (fn, args = {}) => {
    if (!W.sb) throw new Error('not_configured');
    const { data, error } = await W.sb.rpc(fn, args);
    if (error) throw error;
    return data;
  };
  /* rpc that toasts errors and returns null instead of throwing */
  W.rpcSafe = async (fn, args = {}) => {
    try { return await W.rpc(fn, args); } catch (e) { W.toast(W.esc(W.errMsg(e)), 'error'); return null; }
  };

  /* ---------- Auth ---------- */
  W.Auth = {
    session: null,
    profile: null,
    ready: false,
    get user() { return this.session ? this.session.user : null; },
    get signedIn() { return Boolean(this.session); },

    async init() {
      if (!W.sb) { this.ready = true; return; }
      const { data } = await W.sb.auth.getSession();
      this.session = data.session;
      // Clean the ?code=… left by the OAuth redirect and restore the intended route.
      if (/[?&]code=/.test(location.search) || /[?&]error=/.test(location.search)) {
        const after = sessionStorage.getItem('wager.after') || '#/';
        sessionStorage.removeItem('wager.after');
        const err = new URLSearchParams(location.search).get('error_description');
        history.replaceState(null, '', location.pathname + after);
        if (err) setTimeout(() => W.toast(W.esc(err), 'error'), 300);
      }
      W.sb.auth.onAuthStateChange((event, session) => {
        const was = Boolean(this.session);
        this.session = session;
        if (event === 'SIGNED_OUT') { this.profile = null; W.emit('auth'); }
        else if (event === 'SIGNED_IN' && !was) { this.loadProfile().finally(() => W.emit('auth')); }
      });
      if (this.session) {
        try { await this.loadProfile(); } catch (e) { console.error(e); }
      }
      this.ready = true;
    },

    async signIn() {
      if (!W.sb) return W.toast('Supabase is not configured yet.', 'error');
      sessionStorage.setItem('wager.after', location.hash || '#/');
      const { error } = await W.sb.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } },
      });
      if (error) W.toast(W.esc(W.errMsg(error)), 'error');
    },

    async signOut() {
      await W.sb.auth.signOut();
      this.profile = null;
      location.hash = '#/';
      W.emit('auth');
    },

    async loadProfile() {
      // The profile row is created by a database trigger on first sign-in; retry briefly if it isn't there yet.
      for (let i = 0; i < 4; i++) {
        try {
          this.profile = await W.rpc('get_my_profile');
          W.emit('profile');
          return this.profile;
        } catch (e) {
          if (W.errMsg(e) !== MESSAGES.profile_missing || i === 3) throw e;
          await new Promise((r) => setTimeout(r, 800));
        }
      }
    },

    async refresh() {
      if (!this.signedIn) return;
      try { await this.loadProfile(); } catch (e) { /* ignore transient */ }
    },
  };

  /* ---------- Realtime: per-match presence + broadcast ---------- */
  W.matchChannel = (matchId, me, onChange) => {
    if (!W.sb) return { track() {}, send() {}, close() {} };
    const ch = W.sb.channel('match:' + matchId, { config: { presence: { key: me.id }, broadcast: { self: false } } });
    const state = { opponentOnline: false, opponentState: null };
    const emit = () => onChange && onChange(Object.assign({}, state));
    ch.on('presence', { event: 'sync' }, () => {
      const p = ch.presenceState();
      const others = Object.keys(p).filter((k) => k !== me.id);
      state.opponentOnline = others.length > 0;
      if (others.length) state.opponentState = p[others[0]][0];
      emit();
    });
    ch.on('broadcast', { event: 'progress' }, ({ payload }) => { state.opponentState = Object.assign({}, state.opponentState, payload); emit(); });
    ch.on('broadcast', { event: 'finished' }, () => { state.opponentState = Object.assign({}, state.opponentState, { phase: 'finished' }); emit(); onChange && onChange(Object.assign({}, state), 'finished'); });
    let subscribed = false, pending = null;
    ch.subscribe((status) => { if (status === 'SUBSCRIBED') { subscribed = true; if (pending) ch.track(pending); } });
    return {
      track(meta) { pending = meta; if (subscribed) ch.track(meta); },
      send(event, payload) { if (subscribed) ch.send({ type: 'broadcast', event, payload }); },
      close() { try { W.sb.removeChannel(ch); } catch (e) { /* ignore */ } },
    };
  };

  /* ---------- Realtime: listen on a server-issued topic (e.g. "match found") ---------- */
  W.listen = (topic, event, cb) => {
    if (!W.sb || !topic) return { close() {} };
    const ch = W.sb.channel(topic, { config: { broadcast: { self: false } } });
    ch.on('broadcast', { event }, ({ payload }) => cb(payload || {}));
    ch.subscribe();
    return { close() { try { W.sb.removeChannel(ch); } catch (e) { /* ignore */ } } };
  };

  /* ---------- Client error reporting (signed-in users, throttled) ---------- */
  let reported = 0;
  W.reportError = (message, context) => {
    if (!W.sb || !W.Auth.signedIn || reported >= 10) return;
    reported++;
    W.sb.rpc('log_client_error', { p_message: String(message || '').slice(0, 500), p_context: Object.assign({ route: location.hash, ua: navigator.userAgent.slice(0, 160) }, context || {}) }).then(() => {}, () => {});
  };
  window.addEventListener('error', (e) => W.reportError(e.message, { src: (e.filename || '').split('/').pop(), line: e.lineno }));
  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason || {};
    if (r.code || /rate_limited|not_authenticated/.test(r.message || '')) return;   // expected API errors are shown to the user already
    W.reportError(r.message || String(r), { kind: 'promise' });
  });

  /* ---------- Avatar upload (Supabase Storage bucket "avatars") ---------- */
  W.uploadAvatar = async (file) => {
    if (!file || !/^image\/(png|jpeg|webp|gif)$/.test(file.type)) throw new Error('Choose a PNG, JPG, WEBP or GIF image.');
    if (file.size > 2 * 1024 * 1024) throw new Error('Images must be 2 MB or smaller.');
    const uid = W.Auth.user.id;
    const ext = file.type.split('/')[1].replace('jpeg', 'jpg');
    const path = `${uid}/avatar-${Date.now()}.${ext}`;
    const { error } = await W.sb.storage.from('avatars').upload(path, file, { upsert: true, cacheControl: '3600', contentType: file.type });
    if (error) throw error;
    return W.sb.storage.from('avatars').getPublicUrl(path).data.publicUrl;
  };
})(window.W);
