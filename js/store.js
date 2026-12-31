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
    settings: { start: todayKey(), weekStart: 1, wunit: 'lb', punit: 'yd', maxHR: '', restHR: '', runsPerWeek: 3, deloadEvery: 4, plan: 'tri', setup: false },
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

// Saves a week you changed, stamping only the sessions that are different, and in them the parts that are.
// auto: a watch filled the log in. Its numbers get no stamp, so what you typed yourself on another device wins.
function saveWeek(w, auto) {
  let fresh;
  for (const s of w.sessions) {
    const now = JSON.stringify(s);
    if (!seen.has(s.id)) {
      fresh = fresh || generateWeek(w.key, D);
      seen.set(s.id, JSON.stringify(fresh?.sessions.find(x => x.id === s.id)));
    }
    if (seen.get(s.id) !== now) {
      const at = D.t[s.id] = Date.now();
      stampParts(s, JSON.parse(seen.get(s.id) || 'null'), at, auto);
      seen.set(s.id, JSON.stringify(s));
    }
  }
  D.weeks[w.key] = w;
  persistLocal();
}
// Takes out a workout you added. Its slot is remembered, so another device's copy doesn't bring it back.
const goneKey = slot => `gone.${slot}`;
function dropSession(w, id) {
  const s = w.sessions.find(x => x.id === id);
  if (!s?.added) return false;
  w.sessions = w.sessions.filter(x => x !== s);
  D.weeks[w.key] = w; delete D.t[id]; seen.delete(id);
  touch(goneKey(s.slot));
  return true;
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

// ---------- the parts of a workout ----------
/* A workout can change on two devices before they meet: sets typed on the phone, and the same workout ticked off
   from a watch on a laptop. s.pt says when each part last changed (its status, each number in its log, each set,
   each exercise's choice), so both changes are kept. Parts from before v1.22.3 have no time. */
const setOf = z => z && ['w', 'r', 'rir'].some(f => z[f] != null && z[f] !== '') ? z : null;
function partsOf(s) {
  const p = { status: s?.status || 'planned' };
  for (const e of s?.ex || []) p[`ex.${e.k}`] = e.id;
  for (const [f, v] of Object.entries(s?.log || {})) if (f !== 'ex' && v != null && v !== '') p[`log.${f}`] = v;
  for (const [k, e] of Object.entries(s?.log?.ex || {})) {
    if (e.poor) p[`poor.${k}`] = true;
    (e.sets || []).forEach((z, i) => { if (setOf(z)) p[`set.${k}.${i}`] = z; });
  }
  return p;
}
const samePart = (a, b) => a === b || (!!a && !!b && typeof a === 'object' && typeof b === 'object' && ['w', 'r', 'rir'].every(f => String(a[f] ?? '') === String(b[f] ?? '')));
function stampParts(s, before, at, auto) {
  const a = partsOf(before), b = partsOf(s);
  for (const p of new Set([...Object.keys(a), ...Object.keys(b)])) if (!samePart(a[p], b[p]) && !(auto && p.startsWith('log.'))) (s.pt = s.pt || {})[p] = at;
}
/* One workout from two copies of it. win, the copy changed last, decides unless the other one has a newer part, or
   one that win has nothing for. Returns the workout and whether it differs from win. */
function mergeSession(win, lose) {
  const a = partsOf(win), b = partsOf(lose), ta = win.pt || {}, tb = lose.pt || {};
  const out = JSON.parse(JSON.stringify(win)), pt = {};
  const hasSets = (p, k) => Object.keys(p).some(x => x.startsWith(`set.${k}.`));
  let changed = false;
  for (const p of new Set([...Object.keys(ta), ...Object.keys(tb)])) pt[p] = Math.max(ta[p] || 0, tb[p] || 0);
  const newer = p => (tb[p] || 0) - (ta[p] || 0);
  for (const e of out.ex || []) {
    const p = `ex.${e.k}`;
    if (!b[p] || b[p] === e.id) continue;
    // Which exercise it is: the later choice, or without one, the one with sets
    if (newer(p) > 0 || (!newer(p) && hasSets(b, e.k) && !hasSets(a, e.k))) {
      e.id = b[p]; out.custom = true; changed = true;
      if (out.log?.ex?.[e.k] && out.log.ex[e.k].id !== e.id) delete out.log.ex[e.k];
    }
  }
  // Undone before parts had times: its old log stays gone, unless there are sets in it
  const gone = !win.log && !win.pt && !Object.keys(b).some(p => p.startsWith('set.'));
  for (const p of new Set([...Object.keys(a), ...Object.keys(b), ...Object.keys(pt)])) {
    if (p.startsWith('ex.') || samePart(a[p], b[p]) && !/^(set|poor)\./.test(p)) continue;
    if (!(newer(p) > 0 || (!newer(p) && a[p] === undefined && b[p] !== undefined && !gone))) continue;
    if (p === 'status') { out.status = b.status; changed = true; continue; }
    const [kind, k, i] = p.split('.');
    if (kind === 'log') {
      out.log = out.log || {};
      if (b[p] === undefined) delete out.log[k]; else out.log[k] = b[p];
      changed = true; continue;
    }
    const e = out.ex?.find(x => x.k === k), from = lose.log?.ex?.[k];
    let le = out.log?.ex?.[k];
    if (!e || (from && from.id !== e.id) || (b[p] === undefined && !le)) continue;
    if (!le) {
      out.log = out.log || {}; out.log.ex = out.log.ex || {};
      le = out.log.ex[k] = { ...from, sets: [], poor: false };
    }
    const now = kind === 'set' ? setOf(le.sets[+i]) : le.poor || undefined;
    if (samePart(now ?? undefined, b[p])) continue;
    if (kind === 'poor') le.poor = !!b[p];
    else { while (le.sets.length < +i) le.sets.push(null); le.sets[+i] = b[p] ? { ...b[p] } : {}; }
    changed = true;
  }
  if (Object.keys(pt).length) out.pt = pt;
  return { session: out, changed };
}

// ---------- merging two copies ----------
const isTouched = s => s.status !== 'planned' || !!(s.log || s.custom || s.moved || s.started);
const stampOf = (d, s) => d.t[s.id] || (isTouched(s) ? 1 : 0); // copies from before v1.8 have no session stamps
const worth = s => (s.status === 'done' || s.status === 'modified' ? 2 : 0) + (s.log ? 1 : 0);
const loggedCount = d => Object.values(d.weeks).reduce((n, w) => n + w.sessions.filter(s => worth(s) > 1).length, 0);

/* The newer change wins, one session at a time and one part of it at a time (mergeSession), so what is logged on
   the phone and ticked on the laptop are both kept. first: the copies have never met, so the settings of the one with more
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

  // Workouts you added and took out again, on either device
  for (const d of [mine, other]) for (const [k, t] of Object.entries(d.t)) if (k.startsWith('gone.') && alive(d, t)) out.t[k] = Math.max(out.t[k] || 0, t);

  for (const key of new Set([...Object.keys(mine.weeks), ...Object.keys(other.weeks)])) {
    const a = mine.weeks[key], b = other.weeks[key], ids = new Set([a, b].flatMap(w => w ? w.sessions.map(s => s.id) : []));
    const sessions = [];
    for (const id of ids) {
      const sa = a?.sessions.find(s => s.id === id), sb = b?.sessions.find(s => s.id === id);
      if (out.t[goneKey((sa || sb).slot)]) continue;
      const ta = sa ? stampOf(mine, sa) : -1, tb = sb ? stampOf(other, sb) : -1;
      const useA = sa && alive(mine, ta), useB = sb && alive(other, tb);
      if (!useA && !useB) continue;
      const tie = useA && useB && ta === tb, better = tie && worth(sa) > worth(sb);
      const pickA = useA && (!useB || ta > tb || better);
      let picked = pickA ? sa : sb, t = pickA ? ta + (better ? 1 : 0) : tb;
      if (useA && useB) {
        const m = mergeSession(picked, pickA ? sb : sa);
        // Neither device has this version yet: a later stamp makes both take it
        picked = m.session; if (m.changed) t = Math.max(ta, tb) + 1;
      }
      sessions.push(picked);
      if (t > 0) out.t[id] = t;
    }
    if (sessions.length) out.weeks[key] = { ...(a || b), act: !!(a?.act || b?.act), sessions };
  }
  return realign(out);
}
// Brings back sets from an older copy, for workouts that have none now: before v1.22.3 a merge could drop them.
// Nothing older than a reset comes back. Returns whether it found any.
function rescueSets(old) {
  if (D.r) return false;
  const from = realign({ ...old, settings: { ...old.settings, weekStart: D.settings.weekStart } });
  const count = s => Object.keys(partsOf(s)).filter(p => p.startsWith('set.')).length;
  let found = false;
  for (const w of Object.values(D.weeks)) w.sessions.forEach((s, i) => {
    const was = from.weeks[w.key]?.sessions.find(x => x.id === s.id);
    if (!was || count(s) || !count(was) || Object.keys(s.pt || {}).some(p => p.startsWith('set.'))) return;
    w.sessions[i] = mergeSession(s, was).session; D.t[s.id] = Date.now(); found = true;
  });
  return found;
}
// Does this copy hold a change the other one lacks?
const isAhead = (mine, other) => (mine.r || 0) > (other.r || 0) || Object.entries(mine.t).some(([k, t]) => t > (other.t[k] || 0) && !/^\d{4}-\d\d-\d\d$/.test(k));

// Ask the browser not to evict our data (helps on iOS home-screen installs).
try { navigator.storage?.persist?.(); } catch (e) { /* ignore */ }
