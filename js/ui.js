/* Views and interactions. Routes live in the hash: #today #plan #progress #prefs #day-YYYY-MM-DD #w-<session id> */
{
const $ = s => document.querySelector(s);
const main = $('#main');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KIND = { swim: 'Swim', bike: 'Bike', run: 'Run', strength: 'Strength', mobility: 'Mobility' };
const ICON = {
  swim: '<path d="M2 17c2 0 2-1.5 4-1.5s2 1.5 4 1.5 2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5"/><path d="M2 21c2 0 2-1.5 4-1.5s2 1.5 4 1.5 2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5"/><circle cx="17" cy="6" r="2"/><path d="M4 13l5-5 3 3 5-2"/>',
  bike: '<circle cx="5.5" cy="16" r="3.5"/><circle cx="18.5" cy="16" r="3.5"/><path d="M5.5 16l4-8h5l4 8M9.5 8l3 8H5.5M13 4.5h3l-1.5 3.5"/>',
  run: '<circle cx="15" cy="4" r="2"/><path d="M7 21l3-6 3 2v5M5 11l3-3 4 .5 2.5 4 3.5 1M10 15l2-6.5"/>',
  strength: '<path d="M3 9v6M6.5 6.5v11M17.5 6.5v11M21 9v6M6.5 12h11"/>',
  mobility: '<circle cx="12" cy="4" r="2"/><path d="M3 9.5c3 1 6 1.5 9 1.5s6-.5 9-1.5M12 11v4l-4 6M12 15l4 6"/>',
};
const ico = (k, cls = '') => `<span class="ico ${cls}" title="${KIND[k]}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg></span>`;
const ui = { wk: null, month: null, mode: 'week', modal: null, ticks: {}, timer: null, pick: {} };
try { ui.mode = localStorage.getItem('tempo.planMode') || 'week'; } catch (e) { }

// ---------- data helpers ----------
const curKey = () => weekKeyOf(new Date());
const getWeek = key => D.weeks[key] || generateWeek(key, D);
const commit = w => { w.act = w.act || w.key === curKey(); D.weeks[w.key] = w; touch(w.key); };
const findS = id => { const w = getWeek(id.slice(0, 10)); return w ? [w, w.sessions.find(s => s.id === id)] : [null, null]; };
const daySess = (w, d) => w.sessions.filter(s => s.day === d).sort((a, b) => a.ord - b.ord);
const dateOf = (w, d) => addDays(parseYmd(w.key), d);
const isDone = s => s.status === 'done' || s.status === 'modified';
const fmtDate = (d, o) => d.toLocaleDateString(undefined, o || { weekday: 'long', month: 'long', day: 'numeric' });
const fmtMin = m => m >= 60 ? `${Math.floor(m / 60)} h ${pad(Math.round(m % 60))}` : `${Math.round(m)} min`;
const unitW = () => D.settings.wunit;
const unitP = () => D.settings.punit === 'yd' ? 'yd' : 'm';
const num = n => Math.round(n).toLocaleString();
const FEEL = ['Rough', 'Meh', 'OK', 'Good', 'Great'];

function zoneTxt(n) {
  const max = +D.settings.maxHR, rest = +D.settings.restHR;
  const R = [[50, 60], [60, 70], [70, 80], [80, 90], [90, 100]][n - 1], rpe = ['RPE 1–2', 'RPE 3–4', 'RPE 5–6', 'RPE 7–8', 'RPE 9'][n - 1];
  if (!max) return `(${rpe})`;
  const f = p => Math.round(rest ? rest + (max - rest) * p / 100 : max * p / 100);
  return `(${f(R[0])}–${f(R[1])} bpm)`;
}
const fill = t => esc(t).replace(/\{z(\d)\}/g, (_, n) => zoneTxt(+n)).replace(/\{u\}/g, unitP());

function ensureCurrent() {
  const key = curKey();
  if (!phaseFor(key, D)) return null;
  let w = D.weeks[key];
  if (w && w.act) return w;
  if (w) refreshPlanned(w, D); else w = generateWeek(key, D);
  w.act = true;
  commit(w);
  return w;
}
function refreshFrom(key) { for (const w of Object.values(D.weeks)) if (w.key >= key) { refreshPlanned(w, D); touch(w.key); } }

// ---------- small components ----------
const cap = s => s[0].toUpperCase() + s.slice(1);
const intens = s => `<span class="int i-${s.int}"><i></i><i></i><i></i></span>${cap(s.int)}`;
function chip(s) {
  if (s.status === 'done') return '<span class="chip ok">Done</span>';
  if (s.status === 'modified') return '<span class="chip ok">Done · changed</span>';
  if (s.status === 'skipped') return '<span class="chip">Skipped</span>';
  if (s.started) return '<span class="chip go">In progress</span>';
  return s.optional ? '<span class="chip">Optional</span>' : '';
}
const amount = s => s.kind === 'swim' ? `${num(s.dist)} ${unitP()} · ${fmtMin(s.min)}` : fmtMin(s.min);
const srow = s => `<a class="srow st-${s.status}" href="#w-${s.id}">${ico(s.kind)}<span class="sx"><b>${esc(s.title)}</b><small>${KIND[s.kind]} · ${amount(s)} · ${intens(s)}</small></span>${chip(s)}</a>`;
const mainLine = s => s.kind === 'strength' ? s.ex.map(e => esc(EX[e.id].n)).join(' · ') : fill((s.secs.find(x => /Main|Routine|Ride|Run|Session/.test(x.n)) || s.secs[0]).it[0]);

// ---------- Today ----------
function setupCard() {
  const st = D.settings;
  return `<section class="card setup"><h2>Set up your plan</h2>
    <p class="muted">Your plan and logs are saved only in this browser, so each person who opens the app gets their own. You can change these later in Settings.</p>
    <div class="row">
      <label class="fld"><span>Weights</span><select id="pf-wunit"><option value="lb" ${st.wunit === 'lb' ? 'selected' : ''}>Pounds (lb)</option><option value="kg" ${st.wunit === 'kg' ? 'selected' : ''}>Kilograms (kg)</option></select></label>
      <label class="fld"><span>Pool</span><select id="pf-punit"><option value="m" ${st.punit === 'm' ? 'selected' : ''}>Metres</option><option value="yd" ${st.punit === 'yd' ? 'selected' : ''}>Yards</option></select></label>
      <label class="fld"><span>Max heart rate (optional)</span><input id="pf-maxHR" inputmode="numeric" value="${esc(st.maxHR)}" placeholder="e.g. 188"></label>
      <label class="fld"><span>Start week</span><input type="date" id="pf-start" value="${esc(st.start)}"></label>
    </div>
    <button class="btn" data-a="setup-done">Start training</button></section>`;
}
function viewToday() {
  const w = ensureCurrent();
  const head = `<p class="eyebrow">${fmtDate(new Date())}</p>`;
  if (!D.settings.setup) return `<div class="wrap pad narrow">${head}<h1>Welcome</h1>${setupCard()}</div>`;
  if (!w) return `<div class="wrap pad narrow">${head}<h1>Your plan starts ${fmtDate(parseYmd(D.settings.start), { month: 'long', day: 'numeric' })}</h1><p class="muted">Change the start week in <a href="#prefs">Settings</a>.</p></div>`;
  const ss = daySess(w, dayIdx(new Date()));
  const allDone = ss.length && ss.every(s => isDone(s) || s.status === 'skipped');
  return `<div class="wrap pad narrow">${head}
    <h1>${!ss.length ? 'Rest day' : allDone ? 'Done for today' : 'Today'}</h1>
    <p class="muted">${esc(phaseLabel(w.ph))}</p>
    ${!ss.length ? '<p class="card">Nothing scheduled. Easy walk, stretch, sleep well.</p>' : ss.map(s => `
    <article class="card today st-${s.status}">
      <header>${ico(s.kind, 'lg')}<div><h2>${esc(s.title)}</h2><small>${KIND[s.kind]} · ${amount(s)} · ${intens(s)}</small></div>${chip(s)}</header>
      <p>${esc(s.purpose)}</p>
      <p class="main-line">${mainLine(s)}</p>
      <div class="acts"><a class="btn" href="#w-${s.id}" data-a="start" data-id="${s.id}">${isDone(s) ? 'View' : s.started ? 'Continue' : 'Start'}</a><a class="btn ghost" href="#day-${todayKey()}">Options</a></div>
    </article>`).join('')}
  </div>`;
}

// ---------- Plan: week ----------
function planToggle() {
  return `<div class="tabs" role="tablist"><button role="tab" aria-selected="${ui.mode === 'week'}" data-a="mode" data-v="week">Week</button><button role="tab" aria-selected="${ui.mode === 'month'}" data-a="mode" data-v="month">Month</button></div>`;
}
function viewPlan() { return ui.mode === 'month' ? viewMonth() : viewWeek(); }
function viewWeek() {
  const key = ui.wk || curKey(), w = getWeek(key), cur = curKey();
  const head = `<div class="wkbar"><button class="btn ghost sq" data-a="wk" data-d="-1" aria-label="Previous week">‹</button><div><b>Week of ${fmtDate(parseYmd(key), { month: 'long', day: 'numeric' })}</b><small>${w ? esc(phaseLabel(w.ph)) : 'Before your plan started'}</small></div><button class="btn ghost sq" data-a="wk" data-d="1" aria-label="Next week">›</button>${key !== cur ? '<button class="btn sm ghost" data-a="wk" data-d="0">Today</button>' : ''}</div>`;
  if (!w) return `<div class="wrap pad">${planToggle()}${head}<p class="muted">Your plan starts the week of ${fmtDate(parseYmd(D.settings.start), { month: 'long', day: 'numeric' })}.</p></div>`;
  const warn = warnings(w), tk = todayKey(), v = volume(w);
  return `<div class="wrap pad">${planToggle()}${head}
    ${warn.length ? `<details class="note warn"><summary>${warn.length} schedule note${warn.length > 1 ? 's' : ''}</summary><ul>${warn.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}
    <div class="days">${DAYS.map((dn, i) => {
      const dk = ymd(dateOf(w, i)), ss = daySess(w, i), mins = ss.reduce((a, s) => a + s.min, 0);
      return `<section class="day ${dk === tk ? 'now' : ''}"><a class="dh" href="#day-${dk}"><b>${dn}</b><span>${fmtDate(dateOf(w, i), { month: 'short', day: 'numeric' })} · ${ss.length ? fmtMin(mins) : 'Rest'}</span><span class="go">›</span></a>${ss.map(srow).join('')}</section>`;
    }).join('')}</div>
    <p class="muted sm totals">Week total: ${num(v.swim[1])} ${unitP()} swim · ${fmtMin(v.bike[1])} bike · ${fmtMin(v.run[1])} run · ${v.strength[1]} strength sets</p>
  </div>`;
}

// ---------- Plan: month ----------
function viewMonth() {
  const now = new Date(), m = ui.month || `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
  const [y, mo] = m.split('-').map(Number), first = new Date(y, mo - 1, 1), last = new Date(y, mo, 0);
  const start = mondayOf(first), end = addDays(mondayOf(last), 6), tk = todayKey();
  const weeks = [];
  for (let d = start; d <= end; d = addDays(d, 7)) weeks.push(ymd(d));
  const deloads = [];
  const grid = weeks.map(k => {
    const w = phaseFor(k, D) ? getWeek(k) : null;
    if (w?.ph.deload) deloads.push(k);
    return `<div class="mw ${w?.ph.deload ? 'deload' : ''}">${DAYS.map((_, i) => {
      const d = addDays(parseYmd(k), i), dk = ymd(d), ss = w ? daySess(w, i).filter(s => !s.optional || isDone(s)) : [];
      const out = d.getMonth() !== mo - 1;
      return `<a href="#day-${dk}" class="mc ${out ? 'out' : ''} ${dk === tk ? 'now' : ''} ${dk < tk ? 'past' : ''}" aria-label="${fmtDate(d)}: ${ss.map(s => s.title).join(', ') || 'rest'}"><b>${d.getDate()}</b><span>${ss.map(s => `<i class="${isDone(s) ? 'f' : s.status === 'skipped' ? 'x' : ''}">${ico(s.kind, 'xs')}</i>`).join('')}</span></a>`;
    }).join('')}</div>`;
  }).join('');
  return `<div class="wrap pad">${planToggle()}
    <div class="wkbar"><button class="btn ghost sq" data-a="mo" data-d="-1" aria-label="Previous month">‹</button><div><b>${first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</b><small>${deloads.length ? 'Deload week' + (deloads.length > 1 ? 's' : '') + ': ' + deloads.map(k => fmtShort(k)).join(', ') + ' (shaded)' : 'No deload this month'}</small></div><button class="btn ghost sq" data-a="mo" data-d="1" aria-label="Next month">›</button>${m !== `${now.getFullYear()}-${pad(now.getMonth() + 1)}` ? '<button class="btn sm ghost" data-a="mo" data-d="0">Today</button>' : ''}</div>
    <div class="month"><div class="mh">${DAYS.map(d => `<span>${d.slice(0, 1)}</span>`).join('')}</div>${grid}</div>
    <p class="muted sm">Tap a day for details. Filled icons are completed sessions. Future weeks adjust as you train.</p>
  </div>`;
}

// ---------- Day view ----------
function viewDay(dk) {
  const d = parseYmd(dk), w = phaseFor(weekKeyOf(d), D) ? getWeek(weekKeyOf(d)) : null;
  if (!w) return `<div class="wrap pad"><a class="back" href="#plan">‹ Plan</a><p>No plan for this date.</p></div>`;
  const di = dayIdx(d), ss = daySess(w, di);
  return `<div class="wrap pad narrow">
    <a class="back" href="#plan" data-a="plan-to" data-k="${w.key}">‹ Plan</a>
    <h1>${fmtDate(d)}</h1>
    <p class="muted">${esc(phaseLabel(w.ph))} · in recommended order · <button class="lnk" data-a="swapday" data-k="${w.key}" data-d="${di}">Swap with another day</button></p>
    ${ss.map((s, i) => `
    <article class="card sess st-${s.status}">
      <header>${ico(s.kind)}<div><h2>${esc(s.title)}</h2><small>${KIND[s.kind]} · ${amount(s)} · ${intens(s)}</small></div>${chip(s)}</header>
      ${s.subFrom ? `<p class="muted sm">Substituted for ${esc(s.subFrom)}</p>` : ''}${s.mod === 'easier' ? '<p class="muted sm">Eased for low energy</p>' : ''}
      <p>${esc(s.purpose)}</p>
      <dl class="facts"><div><dt>Target</dt><dd>${fill(s.zone)}</dd></div><div><dt>Main work</dt><dd>${mainLine(s)}</dd></div><div><dt>Equipment</dt><dd>${esc(s.eq)}</dd></div><div><dt>Alternative</dt><dd>${esc(s.alt)}</dd></div></dl>
      <div class="acts">
        <a class="btn" href="#w-${s.id}">${isDone(s) ? 'View' : 'Start'}</a>
        ${s.status === 'planned' ? `<button class="btn ghost" data-a="skip" data-id="${s.id}">Skip</button>` : `<button class="btn ghost" data-a="undo" data-id="${s.id}">Reset</button>`}
        <button class="btn ghost" data-a="move" data-id="${s.id}">Move</button>
        <button class="btn ghost" data-a="sub" data-id="${s.id}">Substitute</button>
        ${s.mod !== 'easier' && s.kind !== 'mobility' ? `<button class="btn ghost" data-a="ease" data-id="${s.id}">Make easier</button>` : ''}
        ${s.orig ? `<button class="btn ghost" data-a="restore" data-id="${s.id}">Restore original</button>` : ''}
        ${i > 0 ? `<button class="btn ghost sq" data-a="ord" data-id="${s.id}" aria-label="Do earlier">↑</button>` : ''}
      </div>
    </article>`).join('') || '<p class="card">Rest day.</p>'}
  </div>`;
}

// ---------- Workout view ----------
function viewWorkout(id) {
  const [w, s] = findS(id);
  if (!s) return `<div class="wrap pad"><p>Workout not found.</p><a href="#today">Back</a></div>`;
  const dk = ymd(dateOf(w, s.day));
  const tick = (i, j) => { const k = `${id}:${i}:${j}`; return `<label class="tick"><input type="checkbox" data-a="tick" data-k="${k}" ${ui.ticks[k] ? 'checked' : ''}><span></span></label>`; };
  const secs = s.secs.map((x, i) => `<section class="step"><h3>${esc(x.n)}</h3><ul>${x.it.map((t, j) => `<li>${tick(i, j)}<span>${fill(t)}</span></li>`).join('')}</ul></section>`).join('');
  const body = s.kind === 'strength' ? secs + s.ex.map(e => exCard(w, s, e, dk)).join('')
    : secs + `<details class="step"><summary>Technique reminders</summary><ul class="dots">${s.tips.map(t => `<li>${fill(t)}</li>`).join('')}</ul><p class="muted">Alternative: ${esc(s.alt)}</p></details>`;
  return `<div class="wrap pad narrow">
    <a class="back" href="#day-${dk}">‹ ${fmtDate(dateOf(w, s.day), { weekday: 'long', month: 'short', day: 'numeric' })}</a>
    <header class="wh">${ico(s.kind, 'lg')}<div><h1>${esc(s.title)}</h1><p>${esc(s.purpose)}</p></div></header>
    <div class="metrics">
      <div><small>Duration</small><b>${fmtMin(s.min)}</b></div>
      ${s.kind === 'swim' ? `<div><small>Distance</small><b>${num(s.dist)} ${unitP()}</b></div>` : ''}
      ${s.kind === 'strength' ? `<div><small>Working sets</small><b>${s.ex.reduce((a, e) => a + e.sets, 0)}</b></div>` : ''}
      <div><small>Intensity</small><b>${intens(s)}</b></div>
      <div class="wide"><small>Target</small><b>${fill(s.zone)}</b></div>
    </div>
    ${chip(s) ? `<p>${chip(s)}</p>` : ''}
    <p class="muted sm">Equipment: ${esc(s.eq)}</p>
    ${body}
    ${logCard(s)}
  </div>`;
}
function exCard(w, s, e, dk) {
  const x = EX[e.id], t = target(e, D, dk, w.ph?.deload), lg = s.log?.ex?.[e.k];
  const unitTxt = x.type === 'time' ? 'sec' : x.type === 'carry' ? unitP() : 'reps';
  const tw = t.w == null ? 'Pick a weight' : t.w ? `${t.w} ${unitW()}` : 'Bodyweight';
  const rows = Array.from({ length: e.sets }, (_, i) => {
    const st = lg?.sets?.[i] || {};
    return `<div class="set"><span class="sn">${i + 1}</span>
      <label><small>${unitW()}</small><input inputmode="decimal" data-set="${s.id}|${e.k}|${i}|w" value="${esc(st.w ?? '')}" placeholder="${t.w ?? ''}"></label>
      <label><small>${unitTxt}</small><input inputmode="numeric" data-set="${s.id}|${e.k}|${i}|r" value="${esc(st.r ?? '')}" placeholder="${t.r}"></label>
      <label><small>RIR</small><select data-set="${s.id}|${e.k}|${i}|rir">${['', '0', '1', '2', '3', '4+'].map(v => `<option ${String(st.rir ?? '') === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <button class="btn sq ${st.r ? 'done' : 'ghost'}" data-a="fillset" data-p="${s.id}|${e.k}|${i}" aria-label="Log set ${i + 1} at target and start rest">✓</button></div>`;
  }).join('');
  const others = STR[s.tpl].slots.find(z => z.k === e.k).pool.filter(p => p !== e.id);
  const last = t.last ? `${fmtShort(t.last.date)}: ${t.last.sets.map(z => `${z.w || 'BW'}×${z.r}`).join(', ')}` : 'No record yet';
  return `<section class="ex">
    ${e.ss ? `<p class="ss">${esc(e.ss)}</p>` : ''}
    <h3>${esc(x.n)}</h3>
    <p class="muted sm">${esc(x.m)}</p>
    <div class="tgt"><small>Target</small><b>${esc(tw)} × ${t.r}</b><span>${e.sets} sets of ${e.lo}–${e.hi} · rest ${e.rest >= 60 ? (e.rest / 60) + ' min' : e.rest + ' s'} · ${esc(e.rir)} in reserve</span><span>${esc(t.note)}</span></div>
    <p class="muted sm">Last time: ${esc(last)}</p>
    <div class="sets">${rows}</div>
    <label class="chk"><input type="checkbox" data-poor="${s.id}|${e.k}" ${lg?.poor ? 'checked' : ''}> Form or recovery was off (hold the weight next time)</label>
    <details><summary>How to do it</summary><p class="muted sm">${esc(x.eq)}</p><ul class="dots">${x.cues.map(c => `<li>${esc(c)}</li>`).join('')}</ul>
    <div class="alts"><small>Swap for:</small>${others.map(o => `<button class="btn sm ghost" data-a="exswap" data-id="${s.id}" data-k="${e.k}" data-x="${o}">${esc(EX[o].n)}</button>`).join('')}</div></details>
  </section>`;
}
function logCard(s) {
  const l = s.log || {}, p = ui.pick[s.id] || {}, rpe = p.rpe ?? l.rpe, feel = p.feel ?? l.feel;
  const cardio = s.kind === 'swim' || s.kind === 'bike' || s.kind === 'run';
  const dist = s.kind === 'swim' ? unitP() : s.kind === 'run' ? 'km or mi' : 'optional';
  return `<section class="card log"><h2>${s.kind === 'strength' ? 'Finish' : 'Log it'}</h2>
    ${s.kind !== 'strength' ? `<div class="row">
      <label class="fld"><span>Duration (min)</span><input id="lg-min" inputmode="numeric" value="${esc(l.min ?? '')}" placeholder="${s.min}"></label>
      ${cardio ? `<label class="fld"><span>Avg heart rate</span><input id="lg-hr" inputmode="numeric" value="${esc(l.hr ?? '')}" placeholder="bpm"></label>
      <label class="fld"><span>Distance (${dist})</span><input id="lg-dist" inputmode="decimal" value="${esc(l.dist ?? '')}" placeholder="${s.kind === 'swim' ? s.dist : ''}"></label>` : ''}
    </div>` : ''}
    ${s.kind !== 'mobility' ? `<div class="fld"><span>Effort (RPE 1–10)</span><div class="pick p10">${Array.from({ length: 10 }, (_, i) => `<button data-a="pick" data-f="rpe" data-id="${s.id}" data-v="${i + 1}" aria-pressed="${+rpe === i + 1}">${i + 1}</button>`).join('')}</div></div>` : ''}
    <div class="fld"><span>How did your body feel?</span><div class="pick p5">${FEEL.map((f, i) => `<button data-a="pick" data-f="feel" data-id="${s.id}" data-v="${i + 1}" aria-pressed="${+feel === i + 1}">${f}</button>`).join('')}</div></div>
    <label class="fld"><span>Notes</span><textarea id="lg-notes" rows="2" placeholder="${s.kind === 'bike' ? 'Resistance level, cadence, how it felt' : 'Anything worth remembering'}">${esc(l.notes || '')}</textarea></label>
    <div class="acts"><button class="btn" data-a="complete" data-id="${s.id}" data-m="0">Complete</button><button class="btn ghost" data-a="complete" data-id="${s.id}" data-m="1">Complete with changes</button>${s.status === 'planned' ? `<button class="btn ghost" data-a="skip" data-id="${s.id}">Skip</button>` : `<button class="btn ghost" data-a="undo" data-id="${s.id}">Reset</button>`}</div>
  </section>`;
}

// ---------- Progress ----------
function weekKeysBack(n) {
  const cur = curKey(), out = [];
  for (let i = n - 1; i >= 0; i--) { const k = ymd(addDays(parseYmd(cur), -7 * i)); if (k >= D.settings.start) out.push(k); }
  return out;
}
// Sessions of a kind in the given weeks, only up to today (future days are not "missed").
function sessionsIn(keys, kind) {
  const tk = todayKey(), out = [];
  for (const k of keys) { const w = D.weeks[k]; if (!w) continue; for (const s of w.sessions) { const dk = ymd(dateOf(w, s.day)); if (dk <= tk && (!kind || s.kind === kind)) out.push({ s, k, dk }); } }
  return out;
}
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const amt = s => s.kind === 'swim' ? (+s.log?.dist || s.dist) : s.kind === 'strength' ? s.ex.reduce((a, e) => a + e.sets, 0) : (+s.log?.min || s.min);
function trendWord(now, before, up, down) { if (now == null || before == null) return ''; const d = now - before; return Math.abs(d) < 0.4 ? 'steady' : d > 0 ? up : down; }
function bars(vals, fmt, labels) {
  const m = Math.max(1, ...vals);
  return `<div class="hist">${vals.map((v, i) => `<div class="hb" title="${esc(labels[i])}: ${esc(fmt(v))}"><span style="height:${Math.max(v ? 6 : 2, v / m * 100)}%" class="${v ? '' : 'z'}"></span><small>${esc(labels[i])}</small></div>`).join('')}</div>`;
}
function sportCard(kind, k8, k4) {
  const fmt = { swim: x => `${num(x)} ${unitP()}`, bike: fmtMin, run: fmtMin, strength: x => `${x} sets`, mobility: x => `${x} session${x === 1 ? '' : 's'}` }[kind];
  const recent = sessionsIn(k4, kind).filter(x => !(x.s.optional && !isDone(x.s)));
  const done = recent.filter(x => isDone(x.s)), prev = sessionsIn(weekKeysBack(8).slice(0, -4), kind).filter(x => isDone(x.s));
  const perWeek = k8.map(k => sessionsIn([k], kind).filter(x => isDone(x.s)).reduce((a, x) => a + (kind === 'mobility' ? 1 : amt(x.s)), 0));
  const rpeNow = avg(done.map(x => +x.s.log?.rpe).filter(Boolean)), rpePrev = avg(prev.map(x => +x.s.log?.rpe).filter(Boolean));
  const feelNow = avg(done.map(x => +x.s.log?.feel).filter(Boolean)), feelPrev = avg(prev.map(x => +x.s.log?.feel).filter(Boolean));
  const stats = [
    ['Completed', recent.length ? `${done.length} of ${recent.length}` : '–'],
    ...(kind !== 'mobility' ? [['Avg effort', rpeNow ? `RPE ${rpeNow.toFixed(1)}` : '–', trendWord(rpeNow, rpePrev, 'higher', 'lower')]] : []),
    ['Feeling', feelNow ? FEEL[Math.round(feelNow) - 1] : '–', trendWord(feelNow, feelPrev, 'improving', 'dipping')],
  ];
  let extra = '';
  if (kind === 'strength') {
    const ids = new Set(); for (const w of Object.values(D.weeks)) for (const s of w.sessions) if (s.log?.ex) for (const e of Object.values(s.log.ex)) if (e.sets?.some(x => +x?.r > 0)) ids.add(e.id);
    const lifts = [...ids].map(id => [id, history(id, D)]).filter(([, h]) => h.length).sort((a, b) => b[1].at(-1).date.localeCompare(a[1].at(-1).date));
    extra = lifts.length ? `<details><summary>Lifts (${lifts.length})</summary><ul class="lifts">${lifts.map(([id, h]) => {
      const l = h.at(-1), top = s => Math.max(...s.sets.map(z => +z.w || 0)), ch = top(l) - top(h[0]);
      return `<li><b>${esc(EX[id]?.n || id)}</b><span>${l.sets.map(z => `${esc(z.w || 'BW')}×${esc(z.r)}`).join(', ')}${h.length > 1 && ch ? ` · ${ch > 0 ? '+' : ''}${ch} ${unitW()} since ${fmtShort(h[0].date)}` : ''}</span></li>`;
    }).join('')}</ul></details>` : '';
  }
  return `<section class="card sport">
    <h2>${ico(kind)} ${KIND[kind]}</h2>
    <div class="stats">${stats.map(([a, b, c]) => `<div><small>${a}</small><b>${b}</b>${c ? `<span>${c}</span>` : ''}</div>`).join('')}</div>
    ${bars(perWeek, fmt, k8.map(fmtShort))}
    <p class="muted sm">${kind === 'mobility' ? 'Sessions' : kind === 'strength' ? 'Sets' : 'Volume'} completed per week. Stats cover the last 4 weeks.</p>
    ${extra}
  </section>`;
}
function viewProgress() {
  const w = ensureCurrent();
  if (!w) return `<div class="wrap pad"><h1>Progress</h1><p class="muted">Your plan has not started yet.</p></div>`;
  const k8 = weekKeysBack(8), k4 = k8.slice(-4), all = sessionsIn(k4).filter(x => !(x.s.optional && !isDone(x.s)));
  const done = all.filter(x => isDone(x.s)), hours = done.reduce((a, x) => a + (+x.s.log?.min || x.s.min), 0) / 60;
  const ck = D.checkins[w.key]?.fatigue, prevCk = D.checkins[ymd(addDays(parseYmd(w.key), -7))]?.fatigue, ov = D.overrides[w.key];
  let next = null; for (let i = 0; i < 10 && !next; i++) { const k = ymd(addDays(parseYmd(w.key), 7 * i)); if (phaseFor(k, D)?.deload) next = k; }
  let msg = '';
  if (ov) msg = `<p class="note">${ov === 'deload' ? 'You made this a deload week.' : 'You postponed this week’s deload.'} <button class="lnk" data-a="deload-undo">Undo</button></p>`;
  else if (!w.ph.deload && ck && (ck === 5 || (ck >= 4 && prevCk >= 4))) msg = `<div class="note warn">Fatigue is building. A lighter week now will pay off. <button class="btn sm" data-a="deload-now">Make this a deload week</button></div>`;
  else if (w.ph.deload && ck && ck <= 2) msg = `<div class="note">Feeling fresh in a deload week? <button class="btn sm ghost" data-a="deload-push">Push the deload back a week</button></div>`;
  const rec = k8.map(k => D.checkins[k]?.fatigue ? 6 - D.checkins[k].fatigue : 0);
  const feelAll = avg(done.map(x => +x.s.log?.feel).filter(Boolean));
  return `<div class="wrap pad">
    <h1>Progress</h1>
    <p class="lead">Last 4 weeks: <b>${done.length} of ${all.length}</b> sessions · <b>${hours.toFixed(1)} h</b> trained${feelAll ? ` · body feeling <b>${FEEL[Math.round(feelAll) - 1].toLowerCase()}</b>` : ''}</p>
    <div class="grid">
      <section class="card">
        <h2>Recovery</h2>
        <p class="muted">${esc(phaseLabel(w.ph))}${!w.ph.deload && next ? ` · next deload week of ${fmtShort(next)}` : ''}</p>
        <div class="fld"><span>How recovered do you feel this week?</span><div class="pick p5">${['Fresh', 'Good', 'OK', 'Tired', 'Drained'].map((l, i) => `<button data-a="fatigue" data-v="${i + 1}" aria-pressed="${ck === i + 1}">${l}</button>`).join('')}</div></div>
        ${msg}
        ${bars(rec, v => v ? ['Drained', 'Tired', 'OK', 'Good', 'Fresh'][v - 1] : 'No check-in', k8.map(fmtShort))}
        <p class="muted sm">Taller is fresher. Check in once a week; it steers deload timing.</p>
      </section>
      ${['swim', 'bike', 'run', 'strength', 'mobility'].map(k => sportCard(k, k8, k4)).join('')}
    </div>
  </div>`;
}

// ---------- Settings ----------
function viewPrefs() {
  const st = D.settings;
  const opt = (v, cur, label) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${label}</option>`;
  return `<div class="wrap pad narrow"><h1>Settings</h1>
    <section class="card"><h2>Units and heart rate</h2>
      <div class="row">
        <label class="fld"><span>Weights</span><select id="pf-wunit">${opt('lb', st.wunit, 'Pounds (lb)')}${opt('kg', st.wunit, 'Kilograms (kg)')}</select></label>
        <label class="fld"><span>Pool</span><select id="pf-punit">${opt('m', st.punit, 'Metres')}${opt('yd', st.punit, 'Yards')}</select></label>
        <label class="fld"><span>Max heart rate</span><input id="pf-maxHR" inputmode="numeric" value="${esc(st.maxHR)}" placeholder="e.g. 188"></label>
        <label class="fld"><span>Resting heart rate (optional)</span><input id="pf-restHR" inputmode="numeric" value="${esc(st.restHR)}" placeholder="e.g. 52"></label>
      </div>
      <p class="muted sm">${st.maxHR ? `Zones: ${[1, 2, 3, 4, 5].map(n => `Z${n} ${zoneTxt(n).slice(1, -1)}`).join(' · ')}` : 'Add your max heart rate to see beats-per-minute targets. Until then, targets show RPE.'}</p>
    </section>
    <section class="card"><h2>Plan</h2>
      <div class="row">
        <label class="fld"><span>Start week</span><input type="date" id="pf-start" value="${esc(st.start)}"></label>
        <label class="fld"><span>Deload every</span><select id="pf-deloadEvery">${[3, 4, 5].map(n => opt(n, st.deloadEvery, `${n} weeks`)).join('')}</select></label>
        <label class="fld"><span>Runs per week</span><select id="pf-runsPerWeek">${opt(3, st.runsPerWeek, '3 (easy, workout, brick)')}${opt(2, st.runsPerWeek, '2 (easy, brick)')}</select></label>
      </div>
      <p class="muted sm">Changes rebuild planned sessions from this week on. Completed sessions never change.</p>
    </section>
    <section class="card"><h2>Your data</h2>
      <p class="muted">Everything is stored only in this browser on this device${storageOk ? '' : ' (storage is currently blocked, so changes will not be kept)'}. Anyone else who opens the app gets their own separate plan. To move to another device, copy a backup here and restore it there.</p>
      <div class="acts"><button class="btn ghost" data-a="export">Copy backup</button><button class="btn ghost" data-a="import-open">Restore from backup</button><button class="btn ghost danger" data-a="reset">Reset everything</button></div>
      <div id="data-x"></div>
    </section>
  </div>`;
}

// ---------- modals ----------
function previewMove(w, apply) {
  const before = warnings(w), clone = JSON.parse(JSON.stringify(w)); apply(clone);
  const after = warnings(clone), added = after.filter(x => !before.includes(x)), gone = before.filter(x => !after.includes(x));
  return `<div class="prev">${DAYS.map((d, i) => { const ss = daySess(clone, i); return `<div class="pd"><b>${d.slice(0, 3)}</b><small>${ss.map(s => esc(s.title)).join(' · ') || 'Rest'}</small></div>`; }).join('')}</div>
    ${added.length ? `<div class="note warn"><b>Heads up</b><ul>${added.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '<p class="note">No new conflicts.</p>'}
    ${gone.length ? `<div class="note"><b>Resolved</b><ul>${gone.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}`;
}
const moveFn = (id, to) => w => { const s = w.sessions.find(x => x.id === id); s.day = to; s.ord = Math.max(-1, ...w.sessions.filter(x => x.day === to && x.id !== id).map(x => x.ord)) + 1; };
const swapFn = (a, b) => w => w.sessions.forEach(s => { if (s.day === a) s.day = b; else if (s.day === b) s.day = a; });
function renderModal() {
  const m = ui.modal, box = $('#modal');
  if (!m) { box.hidden = true; box.innerHTML = ''; document.body.classList.remove('lock'); return; }
  let html = '';
  if (m.type === 'move' || m.type === 'swap') {
    const [w, s] = m.type === 'move' ? findS(m.id) : [getWeek(m.k)];
    const from = m.type === 'move' ? s.day : m.d;
    html = `<h2>${m.type === 'move' ? `Move ${esc(s.title)}` : `Swap ${DAYS[from]} with…`}</h2>
      <div class="pick p7">${DAYS.map((d, i) => `<button data-a="day" data-v="${i}" aria-pressed="${m.to === i}" ${i === from ? 'disabled' : ''}>${d.slice(0, 3)}</button>`).join('')}</div>
      ${m.to != null ? previewMove(w, m.type === 'move' ? moveFn(m.id, m.to) : swapFn(from, m.to)) : '<p class="muted">Pick a day to preview the week. Nothing changes until you confirm.</p>'}
      <div class="acts"><button class="btn" data-a="confirm" ${m.to == null ? 'disabled' : ''}>Confirm</button><button class="btn ghost" data-a="close">Cancel</button></div>`;
  } else if (m.type === 'sub') {
    const [w, s] = findS(m.id), c = ctxOf(w, D);
    const opts = (s.kind === 'strength' ? ['strA', 'strB', 'strC'] : SUBS[s.kind]).filter(k => k !== s.cat);
    html = `<h2>Substitute ${esc(s.title)}</h2><p class="muted">Pick an equivalent session. Single exercises can be swapped inside a strength workout.</p>
      <div class="list">${opts.map(k => { const b = build(k, c, D); return `<button class="srow" data-a="subpick" data-v="${k}">${ico(b.kind)}<span class="sx"><b>${esc(b.title)}</b><small>${KIND[b.kind]} · ${fmtMin(b.min)} · ${intens(b)}</small></span></button>`; }).join('')}</div>
      <div class="acts"><button class="btn ghost" data-a="close">Cancel</button></div>`;
  } else if (m.type === 'reset') {
    html = `<h2>Reset everything?</h2><p>This deletes every week, log and setting in this browser. Copy a backup first if you might want it.</p><div class="acts"><button class="btn danger" data-a="reset-yes">Delete all data</button><button class="btn ghost" data-a="close">Cancel</button></div>`;
  }
  box.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
  box.hidden = false; document.body.classList.add('lock');
}

// ---------- routing ----------
function render() {
  ensureCurrent();
  const h = location.hash.slice(1) || 'today';
  let html, tab = h;
  if (h.startsWith('day-')) { html = viewDay(h.slice(4)); tab = h.slice(4) === todayKey() ? 'today' : 'plan'; }
  else if (h.startsWith('w-')) { html = viewWorkout(h.slice(2)); tab = 'today'; }
  else if (h === 'plan') html = viewPlan();
  else if (h === 'progress') html = viewProgress();
  else if (h === 'prefs') html = viewPrefs();
  else { html = viewToday(); tab = 'today'; }
  main.innerHTML = html;
  document.querySelectorAll('.nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + tab));
  renderModal();
}
let lastHash = location.hash;
addEventListener('hashchange', () => { if (location.hash !== lastHash) { lastHash = location.hash; render(); scrollTo(0, 0); } });

// ---------- actions ----------
function setStatus(id, status) { const [w, s] = findS(id); s.status = status; if (status === 'planned') delete s.started; commit(w); render(); }
function readLog(s) {
  const v = id => { const e = document.getElementById(id); return e ? e.value.trim() : ''; };
  const l = s.log || {}, p = ui.pick[s.id] || {};
  if (s.kind !== 'strength') l.min = v('lg-min') ? +v('lg-min') : null;
  if (document.getElementById('lg-hr')) { l.hr = v('lg-hr') ? +v('lg-hr') : null; l.dist = v('lg-dist') ? +v('lg-dist') : null; }
  if (p.rpe) l.rpe = p.rpe; if (p.feel) l.feel = p.feel;
  l.notes = v('lg-notes'); l.at = l.at || Date.now();
  s.log = l; delete ui.pick[s.id];
}
function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, 2600); }

document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b) { if (e.target.id === 'modal') { ui.modal = null; renderModal(); } return; }
  const a = b.dataset.a, id = b.dataset.id;
  if (a === 'start') { const [w, s] = findS(id); if (!s.started && !isDone(s)) { s.started = Date.now(); commit(w); } return; }
  if (a === 'tick') { ui.ticks[b.dataset.k] = b.checked; return; }
  e.preventDefault();
  if (a === 'wk') { const d = +b.dataset.d; ui.wk = d ? ymd(addDays(parseYmd(ui.wk || curKey()), 7 * d)) : curKey(); render(); }
  else if (a === 'mo') { const n = new Date(), [y, m] = (ui.month || `${n.getFullYear()}-${n.getMonth() + 1}`).split('-').map(Number), d = +b.dataset.d, x = d ? new Date(y, m - 1 + d, 1) : n; ui.month = `${x.getFullYear()}-${pad(x.getMonth() + 1)}`; render(); }
  else if (a === 'mode') { ui.mode = b.dataset.v; try { localStorage.setItem('tempo.planMode', ui.mode); } catch (er) { } render(); }
  else if (a === 'plan-to') { ui.wk = b.dataset.k; location.hash = 'plan'; }
  else if (a === 'setup-done') { D.settings.setup = true; touch('core'); render(); }
  else if (a === 'skip') setStatus(id, 'skipped');
  else if (a === 'undo') setStatus(id, 'planned');
  else if (a === 'complete') { const [w, s] = findS(id); readLog(s); s.status = b.dataset.m === '1' ? 'modified' : 'done'; commit(w); toast('Saved. Nice work.'); location.hash = 'today'; render(); }
  else if (a === 'pick') { (ui.pick[id] = ui.pick[id] || {})[b.dataset.f] = +b.dataset.v; b.parentElement.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); }
  else if (a === 'ease') { const [w, s] = findS(id); s.orig = s.orig || JSON.parse(JSON.stringify({ ...s, orig: undefined })); Object.assign(s, easier(s, ctxOf(w, D), D), { custom: true }); commit(w); render(); toast('Eased for today'); }
  else if (a === 'restore') {
    const [w, s] = findS(id); if (!s.orig) return;
    const { day, ord } = s, o = s.orig;
    Object.keys(s).forEach(k => delete s[k]); Object.assign(s, o, { day, ord, status: 'planned', log: null });
    commit(w); render(); toast('Original session restored');
  }
  else if (a === 'ord') { const [w, s] = findS(id); const ss = daySess(w, s.day), i = ss.indexOf(s), o = ss[i - 1]; if (o) { [s.ord, o.ord] = [o.ord, s.ord]; commit(w); render(); } }
  else if (a === 'move') { ui.modal = { type: 'move', id, to: null }; renderModal(); }
  else if (a === 'swapday') { ui.modal = { type: 'swap', k: b.dataset.k, d: +b.dataset.d, to: null }; renderModal(); }
  else if (a === 'day') { ui.modal.to = +b.dataset.v; renderModal(); }
  else if (a === 'confirm') {
    const m = ui.modal;
    if (m.type === 'move') { const [w] = findS(m.id); moveFn(m.id, m.to)(w); commit(w); toast(`Moved to ${DAYS[m.to]}`); }
    else { const w = getWeek(m.k); swapFn(m.d, m.to)(w); commit(w); toast(`${DAYS[m.d]} and ${DAYS[m.to]} swapped`); }
    ui.modal = null; render();
  }
  else if (a === 'sub') { ui.modal = { type: 'sub', id }; renderModal(); }
  else if (a === 'subpick') {
    const [w, s] = findS(ui.modal.id), nb = build(b.dataset.v, ctxOf(w, D), D);
    const keep = { id: s.id, slot: s.slot, day: s.day, ord: s.ord, optional: s.optional, status: 'planned', log: null };
    const orig = s.orig || JSON.parse(JSON.stringify(s)); delete orig.orig;
    const from = s.subFrom || s.title;
    Object.keys(s).forEach(k => delete s[k]); Object.assign(s, nb, keep, { custom: true, subFrom: from, orig });
    commit(w); ui.modal = null; render(); toast('Substituted');
  }
  else if (a === 'close') { ui.modal = null; renderModal(); }
  else if (a === 'fatigue') { const w = ensureCurrent(); D.checkins[w.key] = { fatigue: +b.dataset.v }; touch('core'); render(); }
  else if (a === 'deload-now' || a === 'deload-push' || a === 'deload-undo') {
    const k = curKey();
    if (a === 'deload-undo') delete D.overrides[k]; else D.overrides[k] = a === 'deload-now' ? 'deload' : 'normal';
    touch('core'); refreshFrom(k); render(); toast(a === 'deload-now' ? 'This week is now a deload' : 'Updated');
  }
  else if (a === 'fillset') {
    const [sid, k, i] = b.dataset.p.split('|'), [w, s] = findS(sid), e = s.ex.find(x => x.k === k), t = target(e, D, ymd(dateOf(w, s.day)), w.ph?.deload);
    const [wi, ri] = b.closest('.set').querySelectorAll('input');
    if (!wi.value && t.w != null) wi.value = t.w;
    if (!ri.value) ri.value = t.r;
    saveSet(sid, k, +i); b.classList.add('done'); b.classList.remove('ghost'); startTimer(e.rest);
  }
  else if (a === 'exswap') {
    const [w, s] = findS(id), e = s.ex.find(x => x.k === b.dataset.k);
    e.id = b.dataset.x; s.custom = true;
    if (s.log?.ex?.[e.k]) delete s.log.ex[e.k];
    D.exSubs[`${w.ph.block}:${e.k}`] = e.id; touch('core');
    commit(w); render(); toast(`Swapped to ${EX[e.id].n} for the rest of this block`);
  }
  else if (a === 'timer-stop') stopTimer();
  else if (a === 'timer-add') { if (ui.timer) ui.timer.end += 30000; }
  else if (a === 'export') {
    const txt = JSON.stringify(D);
    $('#data-x').innerHTML = `<label class="fld"><span>Backup</span><textarea rows="4" readonly>${esc(txt)}</textarea></label>`;
    (navigator.clipboard?.writeText(txt) || Promise.reject()).then(() => toast('Backup copied'), () => toast('Select the text below and copy it'));
  }
  else if (a === 'import-open') { $('#data-x').innerHTML = `<label class="fld"><span>Paste a backup</span><textarea id="imp" rows="4"></textarea></label><button class="btn" data-a="import">Restore</button>`; }
  else if (a === 'import') {
    try { const d = JSON.parse($('#imp').value); if (!d.settings || !d.weeks) throw 0; const base = defaults(); D = { ...base, ...d, settings: { ...base.settings, ...d.settings, setup: true } }; migrate(); touch('core'); toast('Restored'); render(); }
    catch (er) { toast('That does not look like a backup from this app'); }
  }
  else if (a === 'reset') { ui.modal = { type: 'reset' }; renderModal(); }
  else if (a === 'reset-yes') { D = defaults(); touch('core'); ui.modal = null; ui.wk = null; location.hash = 'today'; render(); toast('All data reset'); }
});

function saveSet(sid, k, i) {
  const [w, s] = findS(sid), e = s.ex.find(x => x.k === k);
  const st = {};
  document.querySelectorAll(`[data-set^="${sid}|${k}|${i}|"]`).forEach(el => { const f = el.dataset.set.split('|')[3]; if (el.value !== '') st[f] = el.value; });
  s.log = s.log || { ex: {} }; s.log.ex = s.log.ex || {};
  const t = target(e, D, ymd(dateOf(w, s.day)), w.ph?.deload);
  const le = s.log.ex[k] = s.log.ex[k] || { id: e.id, sets: [], tr: t.r, tw: t.w };
  le.id = e.id; le.sets[i] = st;
  s.started = s.started || Date.now();
  commit(w);
}
document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.set) { const [sid, k, i] = el.dataset.set.split('|'); saveSet(sid, k, +i); }
  else if (el.dataset.poor) { const [sid, k] = el.dataset.poor.split('|'), [w, s] = findS(sid), ex = s.ex.find(x => x.k === k); s.log = s.log || { ex: {} }; s.log.ex = s.log.ex || {}; const le = s.log.ex[k] = s.log.ex[k] || { id: ex.id, sets: [] }; le.poor = el.checked; commit(w); }
  else if (el.id?.startsWith('pf-')) {
    const f = el.id.slice(3), st = D.settings;
    let v = el.value;
    if (f === 'start') { if (!v) return; v = weekKeyOf(parseYmd(v)); }
    if (f === 'deloadEvery' || f === 'runsPerWeek') v = +v;
    st[f] = v; touch('core');
    if (['start', 'deloadEvery', 'runsPerWeek'].includes(f)) refreshFrom(curKey());
    if (D.settings.setup) { render(); toast('Saved'); }
  }
});

// ---------- rest timer ----------
function startTimer(sec) { ui.timer = { end: Date.now() + sec * 1000 }; tickTimer(); }
function stopTimer() { ui.timer = null; $('#timer').hidden = true; }
function tickTimer() {
  const el = $('#timer'), t = ui.timer;
  if (!t) return;
  const left = Math.ceil((t.end - Date.now()) / 1000);
  el.hidden = false;
  el.classList.toggle('over', left <= 0);
  el.querySelector('b').textContent = left > 0 ? `${Math.floor(left / 60)}:${pad(left % 60)}` : 'Go';
  el.querySelector('small').textContent = left > 0 ? 'Rest' : 'Next set';
  if (left <= 0 && !t.buzzed) { t.buzzed = true; try { navigator.vibrate?.(300); } catch (er) { } }
  if (left < -20) stopTimer();
}
setInterval(tickTimer, 250);

// ---------- boot ----------
// v1 data used run/walk levels; rebuild its planned sessions with the current run program.
function migrate() {
  if ((D.v || 1) < 2) { D.v = 2; D.settings.setup = true; delete D.settings.runLevel; delete D.settings.thirdRun; D.settings.runsPerWeek = D.settings.runsPerWeek || 3; refreshFrom(curKey()); touch('core'); }
}
migrate();
render();
let shownDay = todayKey();
setInterval(() => { if (todayKey() !== shownDay) { shownDay = todayKey(); render(); } }, 60000);
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => { });
}
