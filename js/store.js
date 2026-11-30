/* WAGER — per-device preferences only (sound). All account data lives in Supabase. */
(function (W) {
  const KEY = 'wager.settings.v2';
  let settings = { sound: true };
  try { settings = Object.assign(settings, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* storage unavailable */ }
  W.Settings = {
    get: () => settings,
    set(patch) {
      Object.assign(settings, patch);
      try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch (e) { /* storage unavailable */ }
    },
  };
  // Remove the Phase 1 local-only save so stale fake stats never reappear.
  try { localStorage.removeItem('wager.state.v1'); } catch (e) { /* ignore */ }
})(window.W);
