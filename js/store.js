/* Persistence. All data lives in this browser's localStorage, so every person (and every device)
   has their own private plan and history. Nothing is sent anywhere. Use Settings → backup to move data. */
const STORE_KEY = 'tempo.v1';

function defaults() {
  return {
    v: 4,
    settings: { start: weekKeyOf(new Date()), wunit: 'lb', punit: 'm', maxHR: '', restHR: '', runsPerWeek: 3, deloadEvery: 4, setup: false },
    weeks: {}, checkins: {}, overrides: {}, exSubs: {}, t: {},
  };
}
function loadLocal() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) { const d = JSON.parse(raw), base = defaults(); return { ...base, ...d, settings: { ...base.settings, ...d.settings } }; }
  } catch (e) { /* storage unavailable */ }
  return defaults();
}
let D = loadLocal();
let storageOk = true;

function persistLocal() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(D)); storageOk = true; } catch (e) { storageOk = false; }
}
// name: 'core' or a week key; stamps the change time and saves
function touch(name) { D.t[name] = Date.now(); persistLocal(); }

// Ask the browser not to evict our data (helps on iOS home-screen installs).
try { navigator.storage?.persist?.(); } catch (e) { /* ignore */ }
