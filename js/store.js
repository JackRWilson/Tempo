/* Persistence. All data lives in this browser's localStorage, so every person has their own private
   plan and history. Signing in (js/sync.js) also keeps a copy in your account for your other devices.

   D.t holds when you last changed something: 'set.' and a setting's name, 'core' (check-ins, deload
   choices, exercise swaps, finishing setup) or a session id. Only your own changes are stamped. What the planner works out by itself is
   not, because every device can work that out again. D.r is when everything was last reset or
   restored: anything older is gone. */
const STORE_KEY = 'tempo.v1';

function defaults() {
  return {
    v: 4,
    settings: { start: todayKey(), weekStart: 1, wunit: 'lb', punit: 'yd', maxHR: '', restHR: '', runsPerWeek: 3, deloadEvery: 4, setup: false },
    weeks: {}, checkins: {}, overrides: {}, exSubs: {}, t: {},
  };
}
function withDefaults(d) {
  const base = defaults(), out = { ...base, ...d, settings: { ...base.settings, ...d.settings }, t: d.t || {} };
  // Metres was the default before v1.19, so it only counts as a choice if it was made since
  if (!out.t['set.punit']) out.settings.punit = base.settings.punit;
  return out;
}
function loadLocal() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return withDefaults(JSON.parse(raw));
  } catch (e) { /* storage unavailable */ }
  return defaults();
}
let D = realign(loadLocal());
let storageOk = true;

// Told after every save: js/sync.js, and the dashboard when Tempo runs inside it.
const onSave = new Set();
function persistLocal() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(D)); storageOk = true; } catch (e) { storageOk = false; }
  onSave.forEach(f => f());
}
// Stamps a change you made to the part outside the sessions and saves
function touch(name) { D.t[name] = Date.now(); persistLocal(); }
// Each setting has its own stamp, so a device that hasn't caught up yet can't undo the others by changing one
const setKey = f => `set.${f}`;

// What each session looked like when last saved, to tell which ones a change touched
const seen = new Map();
function remember() {
  seen.clear();
  for (const w of Object.values(D.weeks)) for (const s of w.sessions) seen.set(s.id, JSON.stringify(s));
}
remember();

// Saves a week you changed, stamping only the sessions that are different
function saveWeek(w) {
  let fresh;
  for (const s of w.sessions) {
    const now = JSON.stringify(s);
    if (!seen.has(s.id)) {
      fresh = fresh || generateWeek(w.key, D);
      seen.set(s.id, JSON.stringify(fresh?.sessions.find(x => x.id === s.id)));
    }
    if (seen.get(s.id) !== now) { D.t[s.id] = Date.now(); seen.set(s.id, now); }
  }
  D.weeks[w.key] = w;
  persistLocal();
}
// Saves what the planner worked out itself
function saveDerived() { remember(); persistLocal(); }

// Replaces everything with a restored backup or a fresh start, on every device
function replaceAll(d) {
  const now = Date.now();
  D = realign({ ...d, r: now, t: { core: now + 1 } });
  for (const f of Object.keys(D.settings)) if (f !== 'setup') D.t[setKey(f)] = now + 1;
  for (const w of Object.values(D.weeks)) for (const s of w.sessions) if (isTouched(s)) D.t[s.id] = now + 1;
  saveDerived();
}

// ---------- merging two copies ----------
const isTouched = s => s.status !== 'planned' || !!(s.log || s.custom || s.moved || s.started);
const stampOf = (d, s) => d.t[s.id] || (isTouched(s) ? 1 : 0); // copies from before v1.8 have no session stamps
const worth = s => (s.status === 'done' || s.status === 'modified' ? 2 : 0) + (s.log ? 1 : 0);
const loggedCount = d => Object.values(d.weeks).reduce((n, w) => n + w.sessions.filter(s => worth(s) > 1).length, 0);

/* The newer change wins, one session at a time, so a workout logged on the phone and another ticked
   on the laptop are both kept. first: the copies have never met, so the settings of the one with more
   history win; the plan's start week belongs to that history. */
function mergeData(mine, other, first) {
  const r = Math.max(mine.r || 0, other.r || 0), out = { ...mine, r, weeks: {}, t: {} };
  const alive = (d, stamp) => (d.r || 0) === r || stamp > r;
  const tm = mine.t.core || 0, to = other.t.core || 0, okM = alive(mine, tm), okO = alive(other, to);
  let win = to > tm ? other : mine;
  let whole = false; // all settings from one side, not setting by setting
  if (first && mine.settings.setup && other.settings.setup) { whole = true; win = loggedCount(mine) > loggedCount(other) ? mine : other; }
  if (mine.settings.setup !== other.settings.setup && !out.r) { whole = true; win = mine.settings.setup ? mine : other; }
  if (!okM) win = other; else if (!okO) win = mine;
  const lose = win === mine ? other : mine, both = okM && okO;
  out.v = Math.max(mine.v || 1, other.v || 1);
  out.settings = { ...win.settings };
  out.overrides = { ...win.overrides };
  for (const k of ['checkins', 'exSubs']) out[k] = { ...(both ? lose[k] : {}), ...win[k] };
  // The winner may have the older stamp on a first meeting: raise it, so other devices agree
  out.t.core = (win.t.core || 0) < (lose.t.core || 0) && both ? lose.t.core + 1 : win.t.core || 0;
  for (const k of new Set([...Object.keys(mine.t), ...Object.keys(other.t)])) {
    if (!k.startsWith('set.')) continue;
    const f = k.slice(4), tw = alive(win, win.t[k] || 0) ? win.t[k] || 0 : 0, tl = alive(lose, lose.t[k] || 0) ? lose.t[k] || 0 : 0;
    if (tl > tw && !whole) out.settings[f] = lose.settings[f];
    if (tw || tl) out.t[k] = tl > tw && whole ? tl + 1 : Math.max(tw, tl);
  }

  for (const key of new Set([...Object.keys(mine.weeks), ...Object.keys(other.weeks)])) {
    const a = mine.weeks[key], b = other.weeks[key], ids = new Set([a, b].flatMap(w => w ? w.sessions.map(s => s.id) : []));
    const sessions = [];
    for (const id of ids) {
      const sa = a?.sessions.find(s => s.id === id), sb = b?.sessions.find(s => s.id === id);
      const ta = sa ? stampOf(mine, sa) : -1, tb = sb ? stampOf(other, sb) : -1;
      const useA = sa && alive(mine, ta), useB = sb && alive(other, tb);
      if (!useA && !useB) continue;
      const tie = useA && useB && ta === tb, better = tie && worth(sa) > worth(sb);
      const pickA = useA && (!useB || ta > tb || better);
      sessions.push(pickA ? sa : sb);
      const t = pickA ? ta + (better ? 1 : 0) : tb;
      if (t > 0) out.t[id] = t;
    }
    if (sessions.length) out.weeks[key] = { ...(a || b), act: !!(a?.act || b?.act), sessions };
  }
  return realign(out);
}
// Does this copy hold a change the other one lacks?
const isAhead = (mine, other) => (mine.r || 0) > (other.r || 0) || Object.entries(mine.t).some(([k, t]) => t > (other.t[k] || 0) && !/^\d{4}-\d\d-\d\d$/.test(k));

// Ask the browser not to evict our data (helps on iOS home-screen installs).
try { navigator.storage?.persist?.(); } catch (e) { /* ignore */ }
