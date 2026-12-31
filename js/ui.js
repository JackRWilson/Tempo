/* Views and interactions. Routes live in the hash: #today #plan #progress #prefs #training #build #day-YYYY-MM-DD #w-<session id> */
{
const $ = s => document.querySelector(s);
const main = $('#main');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KIND = { swim: 'Swim', bike: 'Bike', run: 'Run', strength: 'Strength', mobility: 'Mobility' };
const KINDS = Object.keys(KIND);
const ICON = {
  swim: '<path d="M2 17c2 0 2-1.5 4-1.5s2 1.5 4 1.5 2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5"/><path d="M2 21c2 0 2-1.5 4-1.5s2 1.5 4 1.5 2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5"/><circle cx="17" cy="6" r="2"/><path d="M4 13l5-5 3 3 5-2"/>',
  bike: '<circle cx="5.5" cy="16" r="3.5"/><circle cx="18.5" cy="16" r="3.5"/><path d="M5.5 16l4-8h5l4 8M9.5 8l3 8H5.5M13 4.5h3l-1.5 3.5"/>',
  run: '<circle cx="15" cy="4" r="2"/><path d="M7 21l3-6 3 2v5M5 11l3-3 4 .5 2.5 4 3.5 1M10 15l2-6.5"/>',
  strength: '<path d="M3 9v6M6.5 6.5v11M17.5 6.5v11M21 9v6M6.5 12h11"/>',
  mobility: '<circle cx="12" cy="4" r="2"/><path d="M3 9.5c3 1 6 1.5 9 1.5s6-.5 9-1.5M12 11v4l-4 6M12 15l4 6"/>',
};
const ico = (k, cls = '') => `<span class="ico c-${k} ${cls}" title="${KIND[k]}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg></span>`;
const ui = { month: null, modal: null, peek: {}, charts: [], lift: null, logOpen: {}, ahead: false };

// ---------- data helpers ----------
const curKey = () => weekKeyOf(new Date());
const getWeek = key => D.weeks[key] || generateWeek(key, D);
const commit = (w, auto) => { w.act = w.act || w.key === curKey(); saveWeek(w, auto); };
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
const clockTxt = sec => `${Math.floor(sec / 60)}:${pad(Math.floor(sec % 60))}`;
const crumb = (...p) => `<p class="crumb">Tempo${p.map(x => ` <span>›</span> ${esc(x)}`).join('')}</p>`;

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
  D.weeks[key] = w; saveDerived();
  return w;
}
function refreshFrom(key) {
  for (const w of Object.values(D.weeks)) {
    if (!phaseFor(w.key, D)) {
      // now before the program start: drop untouched weeks, keep ones with history
      if (!w.sessions.some(s => s.status !== 'planned' || s.log)) delete D.weeks[w.key]; else w.ph = null;
    } else if (w.key >= key) refreshPlanned(w, D);
    else w.ph = phaseFor(w.key, D);
  }
  saveDerived();
}

// ---------- small components ----------
const cap = s => s[0].toUpperCase() + s.slice(1);
const intens = s => `<span class="int i-${s.int}"><i></i><i></i><i></i></span>${cap(s.int)}`;
function chip(s) {
  if (s.status === 'done') return '<span class="chip ok">Done</span>';
  if (s.status === 'modified') return '<span class="chip ok">Done · changed</span>';
  if (s.status === 'skipped') return '<span class="chip">Skipped</span>';
  return s.optional ? '<span class="chip">Optional</span>' : '';
}
const amount = s => s.kind === 'swim' && s.dist ? `${num(s.dist)} ${unitP()} · ${fmtMin(s.min)}` : fmtMin(s.min);
const meta = s => `${KIND[s.kind]} · ${amount(s)} · ${intens(s)}`;
const srow = s => `<a class="srow g-${s.kind} st-${s.status}" href="#w-${s.id}">${ico(s.kind)}<span class="sx"><b>${esc(s.title)}</b><small>${meta(s)}</small></span>${chip(s)}</a>`;
const lifts = s => s.kind === 'strength' && s.ex.length > 0; // one you wrote yourself has no exercises to log
const mainLine = s => lifts(s) ? s.ex.map(e => esc(EX[e.id].n)).join(' · ') : fill((s.secs.find(x => /Main|Routine|Ride|Run|Session|Workout/.test(x.n)) || s.secs[0]).it[0]);
const dayTotal = (w, d) => w.sessions.filter(x => x.day === d && x.status !== 'skipped' && !(x.optional && x.kind === 'mobility')).reduce((t, x) => t + x.min, 0);

// ---------- Today ----------
function setupCard() {
  const st = D.settings;
  return `<section class="panel setup"><h2>Set up your plan</h2>
    <p class="muted">Your plan and logs are saved in this browser, so each person who opens Tempo gets their own. You can change these later in Settings.</p>
    ${Sync.state.status === 'off' ? `<p class="muted">${Sync.state.hosted ? 'Already using Tempo on another device? Sign in from Orbit\'s Settings, and sign in there too.' : 'Already using Tempo on another device? <button class="lnk" data-a="signin">Sign in with Google</button>'}</p>` : `<p class="muted" id="sync-x">${syncText()}</p>`}
    <p class="planline">Training for <b>${esc(PLANS[planOf(D)].name)}</b> <a class="btn ghost sm" href="#training">Choose another</a></p>
    <div class="row">
      <label class="fld"><span>Weights</span><select id="pf-wunit"><option value="lb" ${st.wunit === 'lb' ? 'selected' : ''}>Pounds (lb)</option><option value="kg" ${st.wunit === 'kg' ? 'selected' : ''}>Kilograms (kg)</option></select></label>
      <label class="fld"><span>Pool</span><select id="pf-punit"><option value="m" ${st.punit === 'm' ? 'selected' : ''}>Metres</option><option value="yd" ${st.punit === 'yd' ? 'selected' : ''}>Yards</option></select></label>
      <label class="fld"><span>Max heart rate (optional)</span><input id="pf-maxHR" inputmode="numeric" value="${esc(st.maxHR)}" placeholder="e.g. 188"></label>
      <label class="fld"><span>Start day</span><input type="date" id="pf-start" value="${esc(st.start)}"></label>
      ${Sync.state.hosted ? '' : weekStartField(st)}
    </div>
    <button class="btn" data-a="setup-done">Start training</button></section>`;
}
const GEAR = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"/><circle cx="12" cy="12" r="3"/></svg>';
// A page's top: its title and way back, which a host can keep at the top of a phone's screen as one bar. The host's
// own gear is part of it there, so the two always move together.
const top_ = html => `<div class="top">${html}${Sync.state.hosted ? `<a class="topgear" href="#prefs" aria-label="Settings">${GEAR}</a>` : ''}</div>`;
function viewToday() {
  const w = ensureCurrent();
  const head = crumb('Today') + `<p class="eyebrow">${fmtDate(new Date())}</p>`;
  if (!D.settings.setup) return `<div class="wrap pad narrow">${head}${top_('<h1>Welcome</h1>')}${setupCard()}</div>`;
  if (!w) return `<div class="wrap pad narrow">${head}${top_(`<h1>Starts ${fmtDate(parseYmd(D.settings.start), { month: 'long', day: 'numeric' })}</h1>`)}<p class="muted">Change the start day in <a href="#prefs">Settings</a>.</p></div>`;
  const di = dayIdx(new Date()), ss = daySess(w, di);
  // The headline says where the day stands; the block, week and time sit under it as pills.
  const left = ss.filter(s => !isDone(s) && s.status !== 'skipped').length;
  const title = !ss.length ? 'Rest day' : !left ? 'Done for today' : `${left} workout${left > 1 ? 's' : ''} left`;
  const pills = [...phaseLabel(w.ph).split(' · '), ...(ss.length ? [`${fmtMin(dayTotal(w, di))} total`] : [])];
  return `<div class="wrap pad today">${crumb('Today')}
    ${top_(`<h1>${title}</h1>`)}
    <div class="cols"><div class="col-main">
    <p class="tpills">${pills.map(p => `<span>${esc(p)}</span>`).join('')}</p>
    ${!ss.length ? '<p class="panel">Nothing scheduled. Easy walk, stretch, sleep well.</p>' : ss.map(s => tcard(w, s, todayKey(), true)).join('')}
    ${addButton(todayKey())}
    </div><div class="col-side">
    ${tomorrow()}
    </div></div>
    ${glance(w)}
  </div>`;
}
const addButton = dk => `<div class="acts addw"><button class="btn ghost sm" data-a="addw" data-d="${dk}">+ Add a workout</button></div>`;
// One workout as a card: what it is, its first steps, and what you can do with it
function tcard(w, s, dk, swap) {
  return `<article class="panel tcard g-${s.kind} st-${s.status}">
      <a class="cover" href="#w-${s.id}" aria-label="Open ${esc(s.title)}"></a>
      <div class="th">${ico(s.kind, 'lg')}<div><h2>${esc(s.title)}</h2><small>${meta(s)}</small></div>${chip(s)}</div>
      ${peek(w, s)}
      <div class="acts tacts">${swap && !isDone(s) ? `<button class="btn ghost sm" data-a="fit" data-id="${s.id}">Swap with another day</button>` : ''}<a class="btn ghost sm sq gear" href="#day-${dk}" aria-label="Options for ${esc(s.title)}" title="Options">${GEAR}</a></div>
    </article>`;
}
// The first few steps of a workout, and once it's done what was logged (by hand or from a watch)
function peek(w, s) {
  if (s.status === 'skipped') return '';
  const st = steps(w, s), l = s.log || {};
  const did = !isDone(s) ? [] : [+l.min ? fmtMin(+l.min) : '', okHR(l.hr) ? `${Math.round(+l.hr)} bpm avg` : '',
    s.kind === 'swim' && +l.dist ? `${num(+l.dist)} ${unitP()}` : '', +l.rpe ? `effort ${l.rpe}/10` : ''].filter(Boolean);
  return `${did.length ? `<p class="did">Logged · ${did.join(' · ')}</p>` : ''}<ol class="peek">${st.slice(0, 6).map(x => `<li><div><b>${esc(x.name)}</b> <span>${esc(x.detail)}</span></div></li>`).join('')}<li class="more" data-of="${st.length}" ${st.length > 6 ? '' : 'hidden'}>and ${st.length - 6} more</li></ol>`;
}
/* On wide screens Today fits the window. When a column has more workouts than room, its steps go to one line
   each, then the longest lists end early with "and 3 more": whole lines only, nothing is ever cut through.
   Every workout keeps a step; if even that is too much, the page scrolls instead. */
function fitToday() {
  const page = main.querySelector('.today'), cols = page?.querySelector('.cols');
  if (!cols || !main.clientHeight) return;
  page.classList.remove('tall');
  const wide = getComputedStyle(cols).display === 'grid';
  const columns = [...page.querySelectorAll('.col-main,.tmrw')].map(el => {
    el.classList.remove('snug');
    const lists = [...el.querySelectorAll('.peek')].map(p => {
      const li = [...p.querySelectorAll('li:not(.more)')], more = p.querySelector('.more'), of = +more.dataset.of;
      const list = { n: li.length, max: li.length, show(n) { list.n = n; li.forEach((x, i) => { x.hidden = i >= n; }); more.hidden = n >= of; more.textContent = `and ${of - n} more`; } };
      list.show(list.max);
      return list;
    });
    return { el, lists };
  });
  if (!wide) return;
  // By layout, not scrollHeight: cards still moving in (a host's entrance) would count as too tall
  const over = el => {
    const last = el.lastElementChild;
    return !!last && last.offsetTop + last.offsetHeight - (last.offsetParent === el ? 0 : el.offsetTop) > el.clientHeight + 1;
  };
  for (const { el } of columns) if (over(el)) el.classList.add('snug');
  for (const { el, lists } of columns) {
    while (over(el)) {
      const long = lists.filter(l => l.n > 1).sort((a, b) => b.n - a.n)[0];
      if (!long) break;
      long.show(long.n - 1);
    }
  }
  if (columns.some(c => over(c.el))) {
    page.classList.add('tall');
    for (const l of columns.flatMap(c => c.lists)) l.show(l.max > 4 ? 3 : l.max);
    return;
  }
  // Room left by a longer line that went may still take a shorter one, or a list's last step in place of "and 1 more"
  for (const { el, lists } of columns) for (const l of lists) {
    for (let n = l.n; n < l.max;) { l.show(++n); if (over(el)) { l.show(n - 1); break; } }
  }
}
// How long a day's workouts are planned to take, under them. Optional mobility isn't in the total, so it's named apart.
function dayTime(w, i) {
  const t = dayTotal(w, i), all = w.sessions.filter(x => x.day === i && x.status !== 'skipped').reduce((n, x) => n + x.min, 0);
  if (!all) return '';
  return `<span class="tot">${t ? `<span>${fmtMin(t)}</span>` : ''}${all > t ? `<span class="xt">${t ? '+ ' : ''}${fmtMin(all - t)} optional</span>` : ''}</span>`;
}
// This week along the bottom, or next week: each day's workouts, and how far along each sport is
function weekGlance(w) {
  const tk = todayKey();
  return `<section class="panel glance"><div class="gh"><h2><a href="#plan">${ui.ahead ? 'Next week' : 'This week'}</a> <small>${fmtDate(dateOf(w, 0), { month: 'short', day: 'numeric' })} to ${fmtDate(dateOf(w, 6), { month: 'short', day: 'numeric' })}</small></h2><button class="btn ghost sm" data-a="ahead">${ui.ahead ? '‹ This week' : 'Next week ›'}</button></div>
    <div class="wkcols">${weekDays().map((dn, i) => {
      const d = dateOf(w, i), dk = ymd(d), ss = daySess(w, i);
      return `<a class="wc ${dk === tk ? 'now' : ''} ${dk < tk ? 'past' : ''}" href="#day-${dk}"><small>${esc(dn.slice(0, 3))} ${d.getDate()}</small>${ss.length ? ss.map(x => `<span class="wi g-${x.kind} st-${x.status} ${!isDone(x) && x.status !== 'skipped' && dk < tk ? 'miss' : ''}">${ico(x.kind, 'xs')}<b>${esc(x.title)}</b><em>${isDone(x) ? '✓' : x.status === 'skipped' ? 'Skipped' : esc(amount(x))}${x.optional ? ' <i class="opt">Optional</i>' : ''}</em></span>`).join('') : '<em class="rest">Rest</em>'}${dayTime(w, i)}</a>`;
    }).join('')}</div>
    <div class="goals">${goals(w)}</div>
  </section>`;
}
const glance = w => weekGlance(ui.ahead ? getWeek(ymd(addDays(parseYmd(w.key), 7))) : w);
// Tomorrow's workouts, as full cards like today's (may fall in next week)
function tomorrow() {
  const d = addDays(new Date(), 1), k = weekKeyOf(d);
  if (!phaseFor(k, D)) return '';
  const tw = getWeek(k), dk = ymd(d), ss = daySess(tw, dayIdx(d)).filter(s => s.status !== 'skipped');
  return `<section class="tmrw"><p class="muted"><a href="#day-${dk}"><b>Tomorrow</b></a> · ${fmtDate(d, { weekday: 'long', month: 'short', day: 'numeric' })}${ss.length ? ` · ${fmtMin(dayTotal(tw, dayIdx(d)))}` : ''}</p>
    ${ss.length ? ss.map(s => tcard(tw, s, dk, false)).join('') : '<p class="panel">Rest day.</p>'}</section>`;
}

// ---------- Plan ----------
// One month, a week to a row from the day weeks start on, like a wall calendar. This week stands out; the rest are dimmed.
function viewPlan() {
  const now = new Date(), m = ui.month || `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
  const [y, mo] = m.split('-').map(Number), first = new Date(y, mo - 1, 1), last = new Date(y, mo, 0);
  const sun = weekStartOf;
  const tk = todayKey(), thisRow = ymd(sun(now)), weeks = {}, deloads = new Set();
  const weekOf = d => { const k = weekKeyOf(d); if (!(k in weeks)) weeks[k] = phaseFor(k, D) ? getWeek(k) : null; return weeks[k]; };
  const rows = [];
  for (let s = sun(first); s <= last; s = addDays(s, 7)) rows.push(s);
  const grid = rows.map(s => `<div class="mw ${ymd(s) === thisRow ? 'cur' : ''}">${[0, 1, 2, 3, 4, 5, 6].map(i => {
    const d = addDays(s, i), dk = ymd(d), w = weekOf(d), ss = w ? daySess(w, dayIdx(d)) : [];
    if (w?.ph.deload) deloads.add(w.key);
    return `<a href="#day-${dk}" class="mc ${d.getMonth() !== mo - 1 ? 'out' : ''} ${dk === tk ? 'now' : ''} ${dk < tk ? 'past' : ''} ${w?.ph.deload ? 'deload' : ''}" aria-label="${fmtDate(d)}: ${esc(ss.map(x => x.title + (x.optional ? ' (optional)' : '')).join(', ') || 'Rest')}"><b>${d.getDate()}</b>${ss.map(x => `<span class="ev g-${x.kind} ${isDone(x) ? 'f' : x.status === 'skipped' ? 'x' : ''} ${x.optional ? 'o' : ''}">${ico(x.kind, 'xs')}<i>${esc(x.title)}</i>${x.optional ? '<em class="opt">Optional</em>' : ''}${isDone(x) ? '<em class="ck" aria-label="done">✓</em>' : ''}</span>`).join('')}${w ? dayTime(w, dayIdx(d)) : ''}</a>`;
  }).join('')}</div>`).join('');
  const cur = weekOf(now), warn = cur ? warnings(cur) : [], thisMonth = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
  const v = cur && volume(cur);
  return `<div class="wrap pad plan">${crumb('Plan', 'Month')}
    ${top_(`<div class="wkbar"><button class="btn ghost sq" data-a="mo" data-d="-1" aria-label="Previous month">‹</button><div><b>${first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</b><small>${deloads.size ? 'Deload: ' + [...deloads].map(k => 'week of ' + fmtShort(k)).join(', ') + ' (shaded)' : 'No deload this month'}</small></div>${m !== thisMonth ? '<button class="btn sm ghost" data-a="mo" data-d="0">This month</button>' : ''}<button class="btn ghost sq" data-a="mo" data-d="1" aria-label="Next month">›</button></div>`)}
    ${warn.length ? `<details class="note warn"><summary>${warn.length} schedule note${warn.length > 1 ? 's' : ''} this week</summary><ul>${warn.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}
    <p class="planline">Training for <b>${esc(PLANS[planOf(D)].name)}</b> <a class="btn ghost sm" href="#training">Change plan</a></p>
    <div class="panel month"><div class="mh">${weekDays().map(d => `<span>${d.slice(0, 3)}</span>`).join('')}</div>${grid}</div>
    ${v ? (parts => parts ? `<p class="muted sm mono">This week: ${parts}</p>` : '')([['swim', `${num(v.swim[1])} ${unitP()} swim`], ['bike', `${fmtMin(v.bike[1])} bike`], ['run', `${fmtMin(v.run[1])} run`], ['strength', `${v.strength[1]} sets`]].filter(([k]) => v[k][1]).map(([k, t]) => `<span class="t-${k}">${t}</span>`).join(' · ')) : ''}
    <p class="legend">${KINDS.map(k => `<span>${ico(k, 'xs')}${KIND[k]}</span>`).join('')}<span class="lg-o"><i></i>Optional</span></p>
    <p class="muted sm">Faded workouts are still to do. Future weeks adjust as you train.</p>
  </div>`;
}

// ---------- Day view ----------
// Room for what a host knows about a workout (Orbit: Garmin's recording of it), or about the day when id is ''
const hostDay = id => Sync.state.hosted ? `<div data-host-day="${id}"></div>` : '';
function viewDay(dk) {
  const d = parseYmd(dk), w = phaseFor(weekKeyOf(d), D) ? getWeek(weekKeyOf(d)) : null;
  if (!w) return `<div class="wrap pad"><a class="back" href="#plan">‹ Plan</a><p>No plan for this date.</p></div>`;
  const di = dayIdx(d), ss = daySess(w, di);
  const step = (n, name, mark) => {
    const x = addDays(d, n);
    return phaseFor(weekKeyOf(x), D) ? `<a class="btn ghost sm sq" href="#day-${ymd(x)}" aria-label="${name}, ${fmtDate(x)}" title="${fmtDate(x)}">${mark}</a>` : `<span class="btn ghost sm sq" aria-hidden="true">${mark}</span>`;
  };
  return `<div class="wrap pad narrow">
    ${crumb('Plan', fmtDate(d, { weekday: 'short', month: 'short', day: 'numeric' }))}
    ${top_(`<nav class="daynav" aria-label="Other days">${step(-1, 'Previous day', '‹')}${step(1, 'Next day', '›')}</nav>
    <a class="back" href="#plan" data-a="plan-to" data-k="${w.key}">‹ Plan</a>
    <h1>${fmtDate(d)}</h1>`)}
    <p class="muted">${esc(phaseLabel(w.ph))} · ${fmtMin(dayTotal(w, di))} · in recommended order · <button class="lnk" data-a="swapday" data-k="${w.key}" data-d="${di}">Swap whole day</button></p>
    ${ss.map((s, i) => `
    <article class="panel sess g-${s.kind} st-${s.status}">
      <header>${ico(s.kind)}<div><h2><a href="#w-${s.id}">${esc(s.title)}</a></h2><small>${meta(s)}</small></div>${chip(s)}</header>
      ${s.subFrom ? `<p class="muted sm">Substituted for ${esc(s.subFrom)}</p>` : ''}${s.mod === 'easier' ? '<p class="muted sm">Eased for low energy</p>' : ''}${s.adj ? `<p class="muted sm">${esc(s.adj)}</p>` : ''}
      <p>${esc(s.purpose)}</p>
      <dl class="facts"><div><dt>Target</dt><dd>${fill(s.zone)}</dd></div><div><dt>Main work</dt><dd>${mainLine(s)}</dd></div><div><dt>Equipment</dt><dd>${esc(s.eq)}</dd></div><div><dt>Alternative</dt><dd>${esc(s.alt)}</dd></div></dl>
      ${hostDay(s.id)}
      <div class="acts">
        <a class="btn" href="#w-${s.id}">${isDone(s) ? 'View' : 'Open'}</a>
        ${!isDone(s) ? `<button class="btn ghost" data-a="fit" data-id="${s.id}">Swap with another day</button>` : ''}
        ${s.status === 'planned' ? `<button class="btn ghost" data-a="skip" data-id="${s.id}">Skip</button>` : `<button class="btn ghost" data-a="undo" data-id="${s.id}">Reset</button>`}
        <button class="btn ghost" data-a="move" data-id="${s.id}">Move</button>
        <button class="btn ghost" data-a="sub" data-id="${s.id}">Substitute</button>
        ${s.mod !== 'easier' && s.kind !== 'mobility' ? `<button class="btn ghost" data-a="ease" data-id="${s.id}">Make easier</button>` : ''}
        ${s.orig ? `<button class="btn ghost" data-a="restore" data-id="${s.id}">Restore original</button>` : ''}
        ${s.added && !isDone(s) ? `<button class="btn ghost" data-a="dropw" data-id="${s.id}">Remove</button>` : ''}
        ${i > 0 ? `<button class="btn ghost sq" data-a="ord" data-id="${s.id}" aria-label="Do earlier">↑</button>` : ''}
      </div>
    </article>`).join('') || '<p class="panel">Rest day.</p>'}
    ${addButton(dk)}
    ${hostDay('')}
  </div>`;
}

// ---------- Workout view ----------
// Step-by-step instructions for each drill of a mobility routine, found by the name before its dose.
function howTo(s) {
  if (s.kind !== 'mobility') return '';
  const ds = s.secs.flatMap(x => x.it).map(t => t.split(': ')[0]).filter(n => HOW[n]);
  return ds.length ? `<details class="panel step how"><summary>How to do each stretch</summary>${ds.map(n => `<h4>${esc(n)}</h4><ol>${HOW[n].map(t => `<li>${esc(t)}</li>`).join('')}</ol>`).join('')}</details>` : '';
}
function viewWorkout(id) {
  const [w, s] = findS(id);
  if (!s) return `<div class="wrap pad"><p>Workout not found.</p><a href="#today">Back</a></div>`;
  const dk = ymd(dateOf(w, s.day));
  const str = lifts(s), plain = str && !w.ph?.deload && s.mod !== 'easier';
  const fresh = str && !isDone(s) && s.ex.some(e => target(e, D, dk, w.ph?.deload).w == null);
  const secs = s.secs.map(x => `<section class="panel step"><h3>${esc(x.n)}</h3><ul>${x.it.map(t => `<li>${fill(t)}</li>`).join('')}</ul></section>`).join('');
  const body = str ? secs + (fresh ? '<p class="note">No target yet? Pick a weight that leaves the listed reps in reserve (RIR). Next time it is set for you.</p>' : '') + s.ex.map(e => exCard(w, s, e, dk)).join('')
    : secs + howTo(s) + `<details class="panel step"><summary>Technique reminders</summary><ul class="dots">${s.tips.map(t => `<li>${fill(t)}</li>`).join('')}</ul><p class="muted">Alternative: ${esc(s.alt)}</p></details>`;
  const open = ui.logOpen[s.id] || isDone(s) || ['min', 'hr', 'dist', 'rpe', 'feel', 'notes'].some(f => s.log?.[f]);
  return `<div class="wrap pad narrow">
    ${crumb(fmtDate(dateOf(w, s.day), { weekday: 'long' }), s.title)}
    ${top_('<a class="back big" href="#today">‹ Today</a>')}
    <header class="wh g-${s.kind}">${ico(s.kind, 'lg')}<div><h1>${esc(s.title)}</h1><p>${esc(s.purpose)}</p></div></header>
    <div class="metrics">
      <div><small>Duration</small><b>${fmtMin(s.min)}</b></div>
      ${s.kind === 'swim' && s.dist ? `<div><small>Distance</small><b>${num(s.dist)} ${unitP()}</b></div>` : ''}
      <div><small>Intensity</small><b>${intens(s)}</b></div>
      ${plain ? '' : `<div class="wide"><small>Target</small><b>${fill(s.zone)}</b></div>`}
    </div>
    ${chip(s) ? `<p>${chip(s)}</p>` : ''}
    ${s.adj ? `<p class="note">${esc(s.adj)}</p>` : ''}
    ${str ? '' : `<p class="muted sm">Equipment: ${esc(s.eq)}</p>`}
    ${body}
    ${open ? logCard(s) : `<button class="btn wide-btn" data-a="logopen" data-id="${s.id}">${s.kind === 'mobility' ? 'Log this workout' : 'Log time, heart rate and effort'}</button>`}
    ${wnav(w, s)}
  </div>`;
}
// Previous / next workout on the same day
function wnav(w, s) {
  const ss = daySess(w, s.day), i = ss.indexOf(s), prev = ss[i - 1], next = ss[i + 1];
  if (!prev && !next) return '';
  return `<nav class="wnav" aria-label="Other workouts today">${prev ? `<a class="btn ghost g-${prev.kind}" href="#w-${prev.id}"><span>‹ Previous</span><b>${esc(prev.title)}</b></a>` : '<span></span>'}${next ? `<a class="btn ghost g-${next.kind}" href="#w-${next.id}"><span>Next ›</span><b>${esc(next.title)}</b></a>` : ''}</nav>`;
}
function exCard(w, s, e, dk) {
  const x = EX[e.id], t = target(e, D, dk, w.ph?.deload), lg = s.log?.ex?.[e.k];
  const unitTxt = x.type === 'time' ? 'Seconds' : x.type === 'carry' ? `Distance (${unitP()})` : 'Reps';
  const rows = Array.from({ length: e.sets }, (_, i) => {
    const st = lg?.sets?.[i] || {}, at = `${s.id}|${e.k}|${i}`, n = `Set ${i + 1}`;
    return `<div class="set ${+st.r > 0 ? 'ok' : ''}"><span class="sn">${i + 1}</span>
      <input inputmode="decimal" data-set="${at}|w" value="${esc(st.w ?? '')}" placeholder="${t.w ?? ''}" aria-label="${n} weight">
      <input inputmode="numeric" data-set="${at}|r" value="${esc(st.r ?? '')}" placeholder="${t.r}" aria-label="${n} ${unitTxt.toLowerCase()}">
      <select data-set="${at}|rir" aria-label="${n} reps in reserve">${['', '0', '1', '2', '3', '4+'].map(v => `<option ${String(st.rir ?? '') === v ? 'selected' : ''}>${v}</option>`).join('')}</select></div>`;
  }).join('');
  const others = STR[s.tpl].slots.find(z => z.k === e.k).pool.filter(p => p !== e.id);
  const last = t.last && `Last (${fmtShort(t.last.date)}): ${t.last.sets.map(z => `${z.w || 'BW'}×${z.r}`).join(', ')}`;
  return `<section class="panel ex g-strength">
    ${e.ss ? `<p class="ss">${esc(e.ss)}</p>` : ''}
    <h3>${esc(x.n)}</h3>
    <p class="muted sm">${e.sets} × ${e.lo}–${e.hi} · rest ${clockTxt(e.rest)} · ${esc(e.rir)} RIR</p>
    ${t.w == null ? '' : `<p class="tgt"><b>${t.w ? `${t.w} ${unitW()}` : 'Bodyweight'} × ${t.r}</b><span>${esc(last)}</span></p>`}
    <div class="sets"><div class="set hd" aria-hidden="true"><span></span><span>Weight (${unitW()})</span><span>${unitTxt}</span><span>RIR</span></div>${rows}</div>
    <details><summary>How to, swap, flag${lg?.poor ? ' · form felt off' : ''}</summary>
    ${t.note ? `<p class="sm">${esc(t.note)}</p>` : ''}
    <p class="muted sm">${esc(x.m)}. ${esc(x.eq)}.</p><ul class="dots">${x.cues.map(c => `<li>${esc(c)}</li>`).join('')}</ul>
    <label class="chk"><input type="checkbox" data-poor="${s.id}|${e.k}" ${lg?.poor ? 'checked' : ''}> Form felt off (hold the weight next time)</label>
    <div class="alts"><small>Swap for:</small>${others.map(o => `<button class="btn sm ghost" data-a="exswap" data-id="${s.id}" data-k="${e.k}" data-x="${o}">${esc(EX[o].n)}</button>`).join('')}</div></details>
  </section>`;
}
function logCard(s) {
  const l = s.log || {}, rpe = l.rpe, feel = l.feel;
  const strength = s.kind === 'strength', cardio = !strength && s.kind !== 'mobility';
  const dist = s.kind === 'swim' ? unitP() : s.kind === 'run' ? 'km or mi' : 'optional';
  return `<section class="panel log" id="log"><h2>Log workout</h2>
    <div class="row">
      <label class="fld"><span>${strength ? 'Time taken' : 'Duration'} (min)</span><input id="lg-min" inputmode="numeric" value="${esc(l.min ?? '')}" placeholder="${s.min}"></label>
      ${cardio || strength ? `<label class="fld"><span>Avg heart rate</span><input id="lg-hr" inputmode="numeric" value="${esc(l.hr ?? '')}" placeholder="bpm"></label>` : ''}
      ${cardio ? `<label class="fld"><span>Distance (${dist})</span><input id="lg-dist" inputmode="decimal" value="${esc(l.dist ?? '')}" placeholder="${s.kind === 'swim' ? s.dist || '' : ''}"></label>` : ''}
    </div>
    ${strength && s.first ? `<button class="btn ghost sm" data-a="useclock" data-id="${s.id}">Fill time from the workout clock</button>` : ''}
    ${s.kind !== 'mobility' ? `<div class="fld"><span>Effort (RPE 1–10)</span><div class="pick p10">${Array.from({ length: 10 }, (_, i) => `<button data-a="pick" data-f="rpe" data-id="${s.id}" data-v="${i + 1}" aria-pressed="${+rpe === i + 1}">${i + 1}</button>`).join('')}</div></div>` : ''}
    <div class="fld"><span>How did your body feel?</span><div class="pick p5">${FEEL.map((f, i) => `<button data-a="pick" data-f="feel" data-id="${s.id}" data-v="${i + 1}" aria-pressed="${+feel === i + 1}">${f}</button>`).join('')}</div></div>
    <label class="fld"><span>Notes</span><textarea id="lg-notes" rows="2" placeholder="${s.kind === 'bike' ? 'Resistance level, cadence, how it felt' : 'Anything worth remembering'}">${esc(l.notes || '')}</textarea></label>
    <div class="acts"><button class="btn" data-a="complete" data-id="${s.id}" data-m="0">Save as done</button><button class="btn ghost" data-a="complete" data-id="${s.id}" data-m="1">Done with changes</button>${s.status === 'planned' ? `<button class="btn ghost" data-a="skip" data-id="${s.id}">Skip</button>` : `<button class="btn ghost" data-a="undo" data-id="${s.id}">Reset</button>`}</div>
  </section>`;
}

// ---------- charts ----------
// Registers a line chart; drawCharts() draws it at the element's real width after render.
function chart(series, labels, opts = {}) {
  ui.charts.push({ series, labels, opts });
  const i = ui.charts.length - 1;
  return `<figure class="chart" data-c="${i}"><div class="cv"></div>${series.length > 1 ? `<figcaption>${series.map(s => `<span><i class="c-${s.kind || 'acc'}"></i>${esc(s.name)}</span>`).join('')}</figcaption>` : ''}</figure>`;
}
function drawCharts() {
  document.querySelectorAll('.chart').forEach(el => {
    const c = ui.charts[+el.dataset.c]; if (!c) return;
    const W = Math.max(120, el.clientWidth), H = c.opts.h || 150, L = 34, R = 8, T = 10, B = 22;
    const vals = c.series.flatMap(s => s.vals).filter(v => v != null);
    let lo = c.opts.min ?? Math.min(0, ...vals), hi = c.opts.max ?? Math.max(1, ...vals);
    if (hi === lo) hi = lo + 1;
    const n = c.labels.length, x = i => L + (n === 1 ? (W - L - R) / 2 : i * (W - L - R) / (n - 1)), y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
    const fmt = c.opts.fmt || (v => Math.round(v));
    const ticks = [lo, (lo + hi) / 2, hi];
    let svg = ticks.map(t => `<line class="gl" x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}"/><text class="ax" x="${L - 6}" y="${y(t) + 4}" text-anchor="end">${esc(fmt(t))}</text>`).join('');
    const every = Math.ceil(n / Math.max(2, Math.floor((W - L) / 56)));
    svg += c.labels.map((l, i) => (i % every === 0 && n - 1 - i >= every * 0.75) || i === n - 1 ? `<text class="ax" x="${x(i)}" y="${H - 6}" text-anchor="${i === n - 1 && n > 1 ? 'end' : i === 0 && n > 1 ? 'start' : 'middle'}">${esc(l)}</text>` : '').join('');
    for (const s of c.series) {
      let d = '', pen = false;
      s.vals.forEach((v, i) => { if (v == null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`; pen = true; });
      svg += `<path class="ln c-${s.kind || 'acc'} ${s.dash ? 'dash' : ''}" d="${d}"/>`;
      svg += s.vals.map((v, i) => v == null ? '' : `<circle class="pt c-${s.kind || 'acc'}" cx="${x(i)}" cy="${y(v)}" r="3"><title>${esc(c.labels[i])}: ${esc((s.tip || fmt)(v))}</title></circle>`).join('');
    }
    el.querySelector('.cv').innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(c.opts.label || 'Chart')}">${svg}</svg>`;
  });
}
const chartObserver = new ResizeObserver(() => drawCharts());
chartObserver.observe(main);

function easeSession(id) { const [w, s] = findS(id); if (!s || s.mod === 'easier' || s.kind === 'mobility') return false; s.orig = s.orig || JSON.parse(JSON.stringify({ ...s, orig: undefined })); Object.assign(s, easier(s, ctxOf(w, D), D), { custom: true }); commit(w); return true; }

// ---------- Progress ----------
const NW = 12;
function weekKeysBack(n) {
  const cur = curKey(), out = [];
  for (let i = n - 1; i >= 0; i--) { const k = ymd(addDays(parseYmd(cur), -7 * i)); if (k >= D.settings.start) out.push(k); }
  return out;
}
function sessionsIn(keys, kind) {
  const tk = todayKey(), out = [];
  for (const k of keys) { const w = D.weeks[k]; if (!w) continue; for (const s of w.sessions) { const dk = ymd(dateOf(w, s.day)); if (dk <= tk && (!kind || s.kind === kind)) out.push({ s, k, dk }); } }
  return out;
}
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const mins = s => +s.log?.min || s.min;
const amt = s => s.kind === 'swim' ? (+s.log?.dist || s.dist) : s.kind === 'strength' ? (setsLogged(s) || setsTotal(s)) : s.kind === 'mobility' ? 1 : mins(s);
function trendWord(now, before, up, down) { if (now == null || before == null) return ''; const d = now - before; return Math.abs(d) < 0.4 ? 'Steady' : d > 0 ? up : down; }
const doneIn = (k, kind) => sessionsIn([k], kind).filter(x => isDone(x.s));
const UNIT = kind => ({ swim: unitP(), bike: 'min', run: 'min', strength: 'sets', mobility: 'sessions' })[kind];
const planAmt = s => s.kind === 'swim' ? s.dist : s.kind === 'strength' ? setsTotal(s) : s.kind === 'mobility' ? 1 : s.min;
// Done and planned amounts for the whole week, Monday to Sunday
function weekGoal(w, kind) {
  const ss = w.sessions.filter(s => s.kind === kind), d = ss.filter(isDone);
  return { n: d.length, of: ss.length, did: d.reduce((a, s) => a + amt(s), 0), plan: ss.reduce((a, s) => a + planAmt(s), 0) };
}
// How far along each sport is this week. Workouts with no amount of their own (ones you wrote yourself) are counted.
const goals = w => KINDS.map(k => {
  const g = weekGoal(w, k), [did, of, unit] = g.plan ? [g.did, g.plan, UNIT(k)] : [g.n, g.of, g.of === 1 ? 'workout' : 'workouts'];
  return g.of ? `<div class="goal g-${k}">${ico(k, 'xs')}<b>${KIND[k]}</b><span>${num(did)} of ${num(of)} ${unit}</span><div class="bar"><i style="width:${Math.min(100, did / of * 100)}%"></i></div></div>` : '';
}).join('');
function sportCard(w, kind, keys, k4) {
  const unit = UNIT(kind), wk = weekGoal(w, kind);
  const done = sessionsIn(k4, kind).filter(x => isDone(x.s)), prev = sessionsIn(keys.slice(-8, -4), kind).filter(x => isDone(x.s));
  const perWeek = keys.map(k => D.weeks[k] ? doneIn(k, kind).reduce((a, x) => a + amt(x.s), 0) : null);
  const rpeNow = avg(done.map(x => +x.s.log?.rpe).filter(Boolean)), rpePrev = avg(prev.map(x => +x.s.log?.rpe).filter(Boolean));
  const feelNow = avg(done.map(x => +x.s.log?.feel).filter(Boolean)), feelPrev = avg(prev.map(x => +x.s.log?.feel).filter(Boolean));
  const vNow = avg(perWeek.slice(-4).filter(v => v != null)), vPrev = avg(perWeek.slice(-8, -4).filter(v => v != null));
  const stats = [
    ['This week', `${num(wk.did)}/${num(wk.plan)} ${unit}`, wk.plan ? `${Math.round(wk.did / wk.plan * 100)}%` : ''],
    ['Weekly avg', vNow != null ? `${num(vNow)} ${unit}` : '–', vPrev ? `${vNow >= vPrev ? '+' : ''}${Math.round((vNow - vPrev) / vPrev * 100)}% vs prior` : ''],
    ...(kind !== 'mobility' ? [['Effort', rpeNow ? `RPE ${rpeNow.toFixed(1)}` : '–', trendWord(rpeNow, rpePrev, 'Higher', 'Lower')]] : []),
    ...(done.some(x => okHR(x.s.log?.hr) || +x.s.log?.min) ? [
      ['Avg heart rate', (h => h.length ? `${Math.round(avg(h))} bpm` : '–')(done.map(x => +x.s.log?.hr).filter(okHR)), ''],
      ['Avg time', (m => m.length ? fmtMin(avg(m)) : '–')(done.map(x => +x.s.log?.min).filter(Boolean)), '']] : []),
    ['Feeling', feelNow ? FEEL[Math.round(feelNow) - 1] : '–', trendWord(feelNow, feelPrev, 'Improving', 'Dipping')],
  ];
  let extra = '';
  if (kind === 'strength') {
    const ids = new Set(); for (const w of Object.values(D.weeks)) for (const s of w.sessions) if (s.log?.ex) for (const e of Object.values(s.log.ex)) if (e.sets?.some(x => +x?.r > 0)) ids.add(e.id);
    const lifts = [...ids].filter(id => EX[id]).map(id => [id, history(id, D)]).filter(([, h]) => h.length).sort((a, b) => b[1].at(-1).date.localeCompare(a[1].at(-1).date));
    if (lifts.length) {
      const sel = lifts.find(([id]) => id === ui.lift) || lifts[0];
      const e1 = h => Math.max(...h.sets.map(z => (+z.w || 0) ? +z.w * (1 + (+z.r) / 30) : +z.r));
      const pts = sel[1].slice(-12);
      extra = `<div class="lift"><label class="fld"><span>Lift progress (estimated 1-rep max)</span><select id="lift-pick">${lifts.map(([id]) => `<option value="${id}" ${id === sel[0] ? 'selected' : ''}>${esc(EX[id].n)}</option>`).join('')}</select></label>
        ${chart([{ name: EX[sel[0]].n, kind: 'strength', vals: pts.map(e1), tip: v => `${Math.round(v)} ${unitW()}` }], pts.map(p => fmtShort(p.date)), { min: null, label: 'Lift progress', h: 130 })}
        <p class="muted sm">Last: ${pts.at(-1).sets.map(z => `${esc(z.w || 'BW')}×${esc(z.r)}`).join(', ')}</p></div>`;
    }
  }
  return `<section class="panel sport g-${kind}">
    <h2>${ico(kind)} ${KIND[kind]}</h2>
    <div class="stats">${stats.map(([a, b, c]) => `<div><small>${a}</small><b>${b}</b>${c ? `<span>${c}</span>` : ''}</div>`).join('')}</div>
    ${chart([{ name: KIND[kind], kind, vals: perWeek, tip: v => `${num(v)} ${unit}` }], keys.map(fmtShort), { label: `${KIND[kind]} per week`, h: 130 })}
    <p class="muted sm">Completed per week (${unit}). Averages cover the last 4 weeks.</p>
    ${extra}
  </section>`;
}
// Effort for a session: its logged RPE, or what its intensity usually means
const RPE_OF = { easy: 3, moderate: 5, hard: 7 };
const loadOf = s => mins(s) * (+s.log?.rpe || RPE_OF[s.int] || 4);
const counts = s => s.status !== 'skipped' && !(s.optional && s.kind === 'mobility');
// Share of planned sessions (up to today) that were done, per week
function completion(k) {
  const ss = sessionsIn([k]).filter(x => x.s.status === 'skipped' || counts(x.s));
  return ss.length ? ss.filter(x => isDone(x.s)).length / ss.length : null;
}
function datedDone(days) {
  const tk = todayKey(), from = ymd(addDays(new Date(), -days + 1)), out = [];
  for (const w of Object.values(D.weeks)) for (const s of w.sessions) { const dk = ymd(dateOf(w, s.day)); if (isDone(s) && dk >= from && dk <= tk) out.push(s); }
  return out;
}
function analysis(keys) {
  const labels = keys.map(fmtShort), cur = curKey();
  const comp = keys.map(completion);
  // Weeks in a row at 80% or more, counting back from last week (and this one, once it gets there)
  let streak = 0;
  for (const k of [...keys].reverse()) { const c = comp[keys.indexOf(k)]; if (k === cur && (c == null || c < 0.8)) continue; if (c != null && c >= 0.8) streak++; else break; }
  const loadW = keys.map(k => D.weeks[k] ? Math.round(doneIn(k).reduce((a, x) => a + loadOf(x.s), 0)) : null);
  const acute = datedDone(7).reduce((a, s) => a + loadOf(s), 0), chronic = datedDone(28).reduce((a, s) => a + loadOf(s), 0) / 4;
  const ratio = chronic > 0 ? acute / chronic : null;
  const advice = ratio == null ? 'Log a few weeks of training to see this.' : ratio < 0.8 ? 'Lighter than usual. Fine for a deload; otherwise there is room to build.' : ratio <= 1.3 ? 'In the sweet spot: enough to improve, not so much that injury risk climbs.' : ratio <= 1.5 ? 'Building fast. Keep the easy sessions easy and sleep well.' : 'A spike. Consider easing a session or two this week.';
  const mix = { easy: 0, moderate: 0, hard: 0 };
  const month = datedDone(28), cardio = month.filter(s => s.kind !== 'strength' && s.kind !== 'mobility').reduce((n, s) => n + mins(s), 0);
  for (const s of month) mix[s.int in mix ? s.int : 'moderate'] += mins(s);
  const tot = mix.easy + mix.moderate + mix.hard, pc = v => tot ? Math.round(v / tot * 100) : 0;
  // Bests across every logged week
  const best = { run: null, bike: null, swim: null };
  const lifts = {};
  for (const w of Object.values(D.weeks)) for (const s of w.sessions) {
    if (!isDone(s)) continue;
    const dk = ymd(dateOf(w, s.day));
    if (s.kind === 'run' || s.kind === 'bike') { const m = mins(s); if (!best[s.kind] || m > best[s.kind].v) best[s.kind] = { v: m, dk }; }
    if (s.kind === 'swim') { const d = +s.log?.dist || s.dist; if (!best.swim || d > best.swim.v) best.swim = { v: d, dk }; }
    if (s.log?.ex) for (const e of Object.values(s.log.ex)) for (const z of e.sets || []) { const v = (+z?.w || 0) * (1 + (+z?.r || 0) / 30); if (EX[e.id] && +z?.w && (!lifts[e.id] || v > lifts[e.id].v)) lifts[e.id] = { v, dk, w: z.w, r: z.r }; }
  }
  const topLifts = Object.entries(lifts).sort((a, b) => b[1].v - a[1].v).slice(0, 3);
  const pb = [
    ['Longest run', best.run && fmtMin(best.run.v), best.run],
    ['Longest ride', best.bike && fmtMin(best.bike.v), best.bike],
    ['Farthest swim', best.swim && `${num(best.swim.v)} ${unitP()}`, best.swim],
    ...topLifts.map(([id, l]) => [EX[id].n, `${esc(l.w)} ${unitW()} × ${esc(l.r)}`, l]),
  ];
  // Consistency, training load, intensity mix, personal bests
  return [`<section class="panel">
        <h2>Consistency</h2>
        <div class="stats">
          <div><small>Streak</small><b>${streak} week${streak === 1 ? '' : 's'}</b><span>at 80% or more</span></div>
          <div><small>Last 4 weeks</small><b>${(v => v == null ? '–' : `${Math.round(v * 100)}%`)(avg(comp.slice(-4).filter(v => v != null)))}</b><span>of sessions done</span></div>
        </div>
        ${chart([{ name: 'Done', vals: comp.map(v => v == null ? null : Math.round(v * 100)), tip: v => `${v}% done` }], labels, { min: 0, max: 100, fmt: v => `${Math.round(v)}%`, label: 'Share of sessions done per week', h: 130 })}
      </section>`, `<section class="panel">
        <h2>Training load</h2>
        <div class="stats">
          <div><small>Last 7 days</small><b>${num(acute)}</b><span>minutes × effort</span></div>
          <div><small>Compared with your 4-week average</small><b>${ratio == null ? '–' : ratio.toFixed(2)}</b><span>${ratio == null ? '' : ratio < 0.8 ? 'Low' : ratio <= 1.3 ? 'Sweet spot' : ratio <= 1.5 ? 'High' : 'Spike'}</span></div>
        </div>
        <p class="muted sm">${advice}</p>
        ${chart([{ name: 'Load', kind: 'run', vals: loadW, tip: v => `${num(v)} load` }], labels, { label: 'Training load per week', h: 130 })}
      </section>`, `<section class="panel">
        <h2>Intensity mix</h2>
        <p class="muted">Last 4 weeks, by time</p>
        ${tot ? `<div class="mix"><i class="i-easy" style="flex:${mix.easy}"></i><i class="i-moderate" style="flex:${mix.moderate}"></i><i class="i-hard" style="flex:${mix.hard}"></i></div>
        <div class="stats three"><div><small>Easy</small><b>${pc(mix.easy)}%</b><span>${fmtMin(mix.easy)}</span></div><div><small>Moderate</small><b>${pc(mix.moderate)}%</b><span>${fmtMin(mix.moderate)}</span></div><div><small>Hard</small><b>${pc(mix.hard)}%</b><span>${fmtMin(mix.hard)}</span></div></div>
        <p class="muted sm">${cardio < tot / 2 ? 'Mostly strength: a hard day needs an easier one after it to pay off.' : pc(mix.easy) >= 70 ? 'Mostly easy, as endurance training should be: about 80% easy builds the base that the hard days sharpen.' : 'Less easy time than usual for endurance training. About 80% easy lets the hard sessions count.'}</p>` : '<p class="muted">Finish some sessions to see this.</p>'}
      </section>`, `<section class="panel pg-wide">
        <h2>Personal bests</h2>
        ${pb.some(x => x[1]) ? `<ul class="pbs">${pb.filter(x => x[1]).map(([a, b, x]) => `<li><span>${esc(a)}</span><b>${b}</b><small>${fmtShort(x.dk)}</small></li>`).join('')}</ul>` : '<p class="muted">Your longest and heaviest sessions will show here.</p>'}
      </section>`];
}
function viewProgress() {
  const w = ensureCurrent();
  ui.charts = [];
  if (!w) return `<div class="wrap pad">${crumb('Progress')}${top_('<h1>Progress</h1>')}<p class="muted">Your plan has not started yet.</p></div>`;
  const keys = weekKeysBack(NW), k4 = keys.slice(-4), all = w.sessions, done = all.filter(isDone);
  const hours = done.reduce((a, s) => a + mins(s), 0) / 60, hoursPlan = all.reduce((a, s) => a + s.min, 0) / 60;
  const rpe = avg(done.map(s => +s.log?.rpe).filter(Boolean)), feelAll = avg(done.map(s => +s.log?.feel).filter(Boolean));
  const ck = D.checkins[w.key]?.fatigue, prevCk = D.checkins[ymd(addDays(parseYmd(w.key), -7))]?.fatigue, ov = D.overrides[w.key];
  let next = null; for (let i = 0; i < 10 && !next; i++) { const k = ymd(addDays(parseYmd(w.key), 7 * i)); if (phaseFor(k, D)?.deload) next = k; }
  let msg = '';
  if (ov) msg = `<p class="note">${ov === 'deload' ? 'You made this a deload week.' : 'You postponed this week’s deload.'} <button class="lnk" data-a="deload-undo">Undo</button></p>`;
  else if (!w.ph.deload && ck && (ck === 5 || (ck >= 4 && prevCk >= 4))) msg = `<div class="note warn">Fatigue is building. A lighter week now will pay off. <button class="btn sm" data-a="deload-now">Make this a deload week</button></div>`;
  else if (w.ph.deload && ck && ck <= 2) msg = `<div class="note">Feeling fresh in a deload week? <button class="btn sm ghost" data-a="deload-push">Push the deload back a week</button></div>`;
  // Only the sports in your plan, or that you've done
  const kinds = KINDS.filter(k => w.sessions.some(s => s.kind === k) || sessionsIn(keys, k).some(x => isDone(x.s)));
  const labels = keys.map(fmtShort), trends = analysis(keys);
  const hoursBy = kinds.map(k => ({ name: KIND[k], kind: k, vals: keys.map(wk => D.weeks[wk] ? +(doneIn(wk, k).reduce((a, x) => a + mins(x.s), 0) / 60).toFixed(2) : null), tip: v => `${v.toFixed(1)} h` }));
  const recov = keys.map(k => D.checkins[k]?.fatigue ? 6 - D.checkins[k].fatigue : null);
  const feelW = keys.map(k => avg(doneIn(k).map(x => +x.s.log?.feel).filter(Boolean)));
  const rpeW = keys.map(k => { const v = avg(doneIn(k).map(x => +x.s.log?.rpe).filter(Boolean)); return v == null ? null : v / 2; });
  return `<div class="wrap pad prog">
    ${crumb('Progress')}
    ${top_('<h1>This week</h1>')}
    <p class="muted">${fmtShort(w.key)} – ${fmtShort(weekEnd(w.key))} · ${esc(phaseLabel(w.ph))}</p>
    <div class="kpis strip">
      <div><small>Sessions</small><b>${done.length}<em>/${all.length}</em></b></div>
      <div><small>Hours</small><b>${hours.toFixed(1)}<em>/${hoursPlan.toFixed(1)}</em></b></div>
      <div><small>Avg effort</small><b>${rpe ? rpe.toFixed(1) : '–'}<em>${rpe ? ' RPE' : ''}</em></b></div>
      <div><small>Body feeling</small><b>${feelAll ? FEEL[Math.round(feelAll) - 1] : '–'}</b></div>
    </div>
    ${Sync.state.hosted ? '<div id="host-progress"></div>' : ''}
    <div class="pg pg-week"><section class="panel">
      <h2>Done this week</h2>
      ${goals(w)}
    </section>
    <section class="panel">
      <h2>Training hours per week</h2>
      ${chart(hoursBy, labels, { fmt: v => v.toFixed(1), label: 'Hours per sport per week', h: 190 })}
    </section></div>
    <h2 class="pg-h">Trends</h2>
    <div class="pg pg-trends">${trends[0]}${trends[1]}
      <section class="panel">
        <h2>Recovery</h2>
        <p class="muted">${esc(phaseLabel(w.ph))}${!w.ph.deload && next ? ` · next deload week of ${fmtShort(next)}` : ''}</p>
        <div class="fld"><span>How recovered do you feel this week?</span><div class="pick p5">${['Fresh', 'Good', 'OK', 'Tired', 'Drained'].map((l, i) => `<button data-a="fatigue" data-v="${i + 1}" aria-pressed="${ck === i + 1}">${l}</button>`).join('')}</div></div>
        ${msg}
        ${chart([{ name: 'Recovery (check-in)', kind: 'mobility', vals: recov, tip: v => ['Drained', 'Tired', 'OK', 'Good', 'Fresh'][Math.round(v) - 1] }, { name: 'Body feel (logs)', kind: 'swim', vals: feelW, dash: true, tip: v => FEEL[Math.round(v) - 1] }, { name: 'Effort (RPE ÷ 2)', kind: 'run', vals: rpeW, dash: true, tip: v => `RPE ${(v * 2).toFixed(1)}` }], labels, { min: 1, max: 5, fmt: v => ['', 'Low', '', 'Mid', '', 'High'][Math.round(v)] || '', label: 'Recovery, feel and effort', h: 150 })}
        <p class="muted sm">Recovery and feel rising while effort holds steady means you're absorbing the training.</p>
      </section>
      ${trends[2]}${trends[3]}
    </div>
    <h2 class="pg-h">By sport</h2>
    <div class="pg pg-sports">${kinds.map(k => sportCard(w, k, keys, k4)).join('')}</div>
  </div>`;
}

// ---------- Choosing a plan, and building your own ----------
const NOW = () => ({ ri: 0, gi: 0, block: 1, bw: 1, deload: false, every: 4, key: curKey() });
const entryKind = e => e.own ? e.own.k : kindOf(resolve(e.c, NOW()));
const entryName = e => e.own ? e.own.n : catTitle(e.c, D);
const MON = i => NAMES[(i + 1) % 7]; // plans run Monday to Sunday
// A plan's week at a glance: the sports of each day
const strip = days => `<div class="wkstrip">${days.map((day, i) => `<div><small>${MON(i)[0]}</small>${day.map(e => ico(entryKind(e), `xs ${e.o ? 'opt' : ''}`)).join('') || '<em aria-label="Rest">–</em>'}</div>`).join('')}</div>`;
function viewTraining() {
  const cur = planOf(D), made = !!D.settings.own;
  return `<div class="wrap pad">${crumb('Plan', 'Training')}
    ${top_(`<a class="back" href="#${D.settings.setup ? 'plan' : 'today'}">‹ ${D.settings.setup ? 'Plan' : 'Back'}</a><h1>What are you training for?</h1>`)}
    <p class="muted">A new plan starts today. What you've done stays, and you can switch back whenever you like.</p>
    <div class="plans">${Object.entries(PLANS).map(([id, p]) => {
      const days = id === 'own' && !made ? null : planDays(id, D), n = days?.flat().filter(e => !e.o).length, x = days?.flat().filter(e => e.o).length;
      return `<section class="panel planc ${id === cur ? 'on' : ''}"><header><h2>${esc(p.name)}</h2>${id === cur ? '<span class="chip ok">Your plan</span>' : ''}</header>
        <p>${esc(p.about)}</p>
        ${days ? strip(days) + `<p class="muted sm">${n} workout${n === 1 ? '' : 's'} a week${x ? `, and ${x} optional` : ''}</p>` : '<p class="muted sm">It starts as a copy of the plan you have now, so there is something to change.</p>'}
        <div class="acts">${id === cur || !days ? '' : `<button class="btn" data-a="useplan" data-v="${id}">Use this plan</button>`}${id === 'own' ? `<a class="btn ${days ? 'ghost' : ''}" href="#build">${days ? 'Edit' : 'Build it'}</a>` : `<button class="btn ghost" data-a="copyplan" data-v="${id}">Customize</button>`}</div>
      </section>`;
    }).join('')}</div>
  </div>`;
}
// Your own plan's days, as a copy to change. Until there is one, a copy of the plan in use.
const ownDays = () => JSON.parse(JSON.stringify(D.settings.own || ownFrom(planOf(D), D)));
function viewBuild() {
  const days = ownDays(), used = planOf(D) === 'own';
  return `<div class="wrap pad">${crumb('Plan', 'Training', 'Your own')}
    ${top_('<a class="back" href="#training">‹ Training</a><h1>Your own plan</h1>')}
    <p class="muted">${used ? 'This is your plan. Changes count from today on.' : 'Every change is saved. Use the plan when it looks right.'} Every fourth week or so is an easier one, as in the other plans.</p>
    ${used ? '' : '<div class="acts"><button class="btn" data-a="useplan" data-v="own">Use this plan</button></div>'}
    <div class="build">${days.map((day, i) => `<section class="panel"><h2>${MON(i)}</h2>
      ${day.map((e, j) => `<div class="brow g-${entryKind(e)}">${ico(entryKind(e))}<span class="sx"><b>${esc(entryName(e))}</b><small>${e.own ? `${fmtMin(+e.own.m || 30)} · your own` : MIX[e.c] ? 'Changes weekly' : KIND[entryKind(e)]}</small></span>
        <button class="btn ghost sm" data-a="bopt" data-d="${i}" data-i="${j}" aria-pressed="${!!e.o}" title="Optional workouts don't count as missed">Optional</button>
        ${j ? `<button class="btn ghost sm sq" data-a="bup" data-d="${i}" data-i="${j}" aria-label="Do ${esc(entryName(e))} earlier">↑</button>` : ''}
        <button class="btn ghost sm sq" data-a="bdel" data-d="${i}" data-i="${j}" aria-label="Remove ${esc(entryName(e))}">×</button></div>`).join('') || '<p class="muted">Rest day</p>'}
      <div class="acts"><button class="btn ghost sm" data-a="badd" data-d="${i}">+ Add a workout</button></div></section>`).join('')}</div>
  </div>`;
}
function saveOwn(days) { setSetting('own', days); render(); }

// ---------- Settings ----------
function viewPrefs() {
  const st = D.settings;
  const opt = (v, cur, label) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${label}</option>`;
  return `<div class="wrap pad narrow">${crumb('Settings')}${top_('<h1>Settings</h1>')}
    ${Sync.state.hosted ? '' : `<section class="panel"><h2>Units and heart rate</h2>
      <div class="row">
        <label class="fld"><span>Weights</span><select id="pf-wunit">${opt('lb', st.wunit, 'Pounds (lb)')}${opt('kg', st.wunit, 'Kilograms (kg)')}</select></label>
        <label class="fld"><span>Pool</span><select id="pf-punit">${opt('m', st.punit, 'Metres')}${opt('yd', st.punit, 'Yards')}</select></label>
        <label class="fld"><span>Max heart rate</span><input id="pf-maxHR" inputmode="numeric" value="${esc(st.maxHR)}" placeholder="e.g. 188"></label>
        <label class="fld"><span>Resting heart rate (optional)</span><input id="pf-restHR" inputmode="numeric" value="${esc(st.restHR)}" placeholder="e.g. 52"></label>
      </div>
      <p class="muted sm mono">${st.maxHR ? [1, 2, 3, 4, 5].map(n => `Z${n} ${zoneTxt(n).slice(1, -1)}`).join(' · ') : 'Add your max heart rate to see beats-per-minute targets. Until then, targets show RPE.'}</p>
    </section>
    <section class="panel"><h2>Plan</h2>
      <p class="planline">Training for <b>${esc(PLANS[planOf(D)].name)}</b> <a class="btn ghost sm" href="#training">Change plan</a></p>
      <div class="row">
        <label class="fld"><span>Start day</span><input type="date" id="pf-start" value="${esc(st.start)}"></label>
        ${Sync.state.hosted ? '' : weekStartField(st)}
        <label class="fld"><span>Deload every</span><select id="pf-deloadEvery">${[3, 4, 5].map(n => opt(n, st.deloadEvery, `${n} weeks`)).join('')}</select></label>
        ${planOf(D) !== 'tri' ? '' : `<label class="fld"><span>Runs per week</span><select id="pf-runsPerWeek">${opt(3, st.runsPerWeek, '3 (easy, workout, brick)')}${opt(2, st.runsPerWeek, '2 (easy, brick)')}</select></label>`}
      </div>
      <p class="muted sm">Changes rebuild planned sessions from this week on. Completed sessions never change.</p>
    </section>`}
    <section class="panel"><h2>Your data</h2>
      <p class="muted" id="sync-x">${syncText()}</p>
      ${storageOk ? '' : '<p class="note warn">Storage is currently blocked in this browser, so changes will not be kept.</p>'}
      <div class="acts">${Sync.state.hosted ? '' : Sync.state.email ? '<button class="btn ghost" data-a="signout">Sign out</button>' : '<button class="btn" data-a="signin">Sign in with Google</button>'}<button class="btn ghost" data-a="export">Copy backup</button><button class="btn ghost" data-a="import-open">Restore from backup</button><button class="btn ghost danger" data-a="reset">Reset everything</button></div>
      <div id="data-x"></div>
    </section>
    <p class="muted sm mono">Tempo version ${esc(APP_VERSION)}</p>
  </div>`;
}

function syncText() {
  const s = Sync.state;
  if (s.status === 'off') return `Everything is stored only in this browser on this device. ${s.hosted ? 'Sign in from Orbit\'s Settings' : 'Sign in'} to have the same plan on all your devices.`;
  const last = { busy: 'Syncing…', ok: 'Everything is saved.', offline: 'You are offline. Changes will sync when you are back.', error: `Sync is not working right now. Your changes are safe on this device.${s.error ? ` (${esc(s.error)})` : ''}` }[s.status];
  return `Signed in as ${esc(s.email)}. Your plan is the same on every device where you sign in. ${last}`;
}

// ---------- swap: best-fit options ----------
function swapOptions(w, s) {
  const tk = todayKey(), before = warnings(w), out = [];
  for (const o of w.sessions) {
    if (o.day === s.day || isDone(o) || o.status === 'skipped') continue;
    const clone = JSON.parse(JSON.stringify(w)), a = clone.sessions.find(x => x.id === s.id), b = clone.sessions.find(x => x.id === o.id);
    [a.day, b.day] = [b.day, a.day]; [a.ord, b.ord] = [b.ord, a.ord];
    const added = warnings(clone).filter(x => !before.includes(x));
    const t1 = dayTotal(clone, s.day), t2 = dayTotal(clone, o.day);
    const off = t => Math.max(0, t - 90) + Math.max(0, 60 - t);
    const past = ymd(dateOf(w, o.day)) < tk;
    const score = added.length * 30 + (off(t1) + off(t2)) * 0.6 + Math.abs(o.min - s.min) * 0.15 + (past ? 40 : 0) + (o.kind === s.kind ? 0 : 4);
    out.push({ o, added, t1, t2, score, past });
  }
  return out.sort((a, b) => a.score - b.score);
}

// ---------- modals ----------
function previewMove(w, apply) {
  const before = warnings(w), clone = JSON.parse(JSON.stringify(w)); apply(clone);
  const after = warnings(clone), added = after.filter(x => !before.includes(x)), gone = before.filter(x => !after.includes(x));
  return `<div class="prev">${weekDays().map((d, i) => { const ss = daySess(clone, i); return `<div class="pd"><b>${d.slice(0, 3)}</b><small>${ss.map(s => `<span class="t-${s.kind}">${esc(s.title)}</span>`).join(' · ') || 'Rest'}</small></div>`; }).join('')}</div>
    ${added.length ? `<div class="note warn"><b>Heads up</b><ul>${added.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '<p class="note">No new conflicts.</p>'}
    ${gone.length ? `<div class="note"><b>Resolved</b><ul>${gone.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}`;
}
const moveFn = (id, to) => w => { const s = w.sessions.find(x => x.id === id); s.day = to; s.moved = true; s.ord = Math.max(-1, ...w.sessions.filter(x => x.day === to && x.id !== id).map(x => x.ord)) + 1; };
const swapFn = (a, b) => w => w.sessions.forEach(s => { if (s.day === a) { s.day = b; s.moved = true; } else if (s.day === b) { s.day = a; s.moved = true; } });
const pairFn = (id1, id2) => w => { const a = w.sessions.find(x => x.id === id1), b = w.sessions.find(x => x.id === id2); [a.day, b.day] = [b.day, a.day]; [a.ord, b.ord] = [b.ord, a.ord]; a.moved = b.moved = true; };
function renderModal() {
  const m = ui.modal, box = $('#modal');
  if (!m) { box.hidden = true; box.innerHTML = ''; document.body.classList.remove('lock'); return; }
  let html = '';
  if (m.type === 'fit') {
    const [w, s] = findS(m.id), opts = swapOptions(w, s), shown = m.all ? opts : opts.slice(0, 4);
    html = `<h2>Swap ${esc(s.title)}</h2><p class="muted">Best fits first: no new schedule conflicts, both days stay 60–90 min, and similar length.</p>
      <div class="list">${shown.map((x, i) => `<button class="srow opt g-${x.o.kind} ${m.pick === x.o.id ? 'sel' : ''}" data-a="fitpick" data-v="${x.o.id}">${ico(x.o.kind)}<span class="sx"><b>${esc(x.o.title)}${i === 0 && !m.all ? ' <em class="best">Best fit</em>' : ''}</b><small>${dayName(x.o.day)} · ${fmtMin(x.o.min)} · ${intens(x.o)}</small><small class="${x.added.length ? 'bad' : 'good'}">${x.added.length ? esc(x.added[0]) : `No conflicts · ${DAY3[s.day]} ${fmtMin(x.t1)}, ${DAY3[x.o.day]} ${fmtMin(x.t2)}`}${x.past ? ' · earlier this week' : ''}</small></span></button>`).join('') || '<p class="muted">No other planned sessions this week to swap with.</p>'}</div>
      ${!m.all && opts.length > 4 ? '<button class="lnk" data-a="fitall">Show all options</button>' : ''}
      ${m.pick ? (() => { const o = w.sessions.find(x => x.id === m.pick); return `<p class="note">${esc(o.title)} moves to ${dayName(s.day)}; ${esc(s.title)} moves to ${dayName(o.day)}.</p>`; })() : ''}
      <div class="acts"><button class="btn" data-a="fitconfirm" ${m.pick ? '' : 'disabled'}>Swap</button><button class="btn ghost" data-a="close">Cancel</button></div>`;
  } else if (m.type === 'move' || m.type === 'swap') {
    const [w, s] = m.type === 'move' ? findS(m.id) : [getWeek(m.k)];
    const from = m.type === 'move' ? s.day : m.d;
    html = `<h2>${m.type === 'move' ? `Move ${esc(s.title)}` : `Swap ${dayName(from)} with…`}</h2>
      <div class="pick p7">${weekDays().map((d, i) => `<button data-a="day" data-v="${i}" aria-pressed="${m.to === i}" ${i === from ? 'disabled' : ''}>${d.slice(0, 3)}</button>`).join('')}</div>
      ${m.to != null ? previewMove(w, m.type === 'move' ? moveFn(m.id, m.to) : swapFn(from, m.to)) : '<p class="muted">Pick a day to preview the week. Nothing changes until you confirm.</p>'}
      <div class="acts"><button class="btn" data-a="confirm" ${m.to == null ? 'disabled' : ''}>Confirm</button><button class="btn ghost" data-a="close">Cancel</button></div>`;
  } else if (m.type === 'sub') {
    const [w, s] = findS(m.id), c = ctxOf(w, D);
    const opts = SUBS[s.kind].filter(k => k !== s.cat);
    html = `<h2>Substitute ${esc(s.title)}</h2><p class="muted">Pick an equivalent session. Single exercises can be swapped inside a strength workout.</p>
      <div class="list">${opts.map(k => { const b = build(k, c, D); return `<button class="srow g-${b.kind}" data-a="subpick" data-v="${k}">${ico(b.kind)}<span class="sx"><b>${esc(b.title)}</b><small>${meta(b)}</small></span></button>`; }).join('')}</div>
      <div class="acts"><button class="btn ghost" data-a="close">Cancel</button></div>`;
  } else if (m.type === 'add') {
    // For a day of the week you're building (m.mi), or for one date (m.dk)
    const c = m.dk ? ctxOf(getWeek(weekKeyOf(parseYmd(m.dk))), D) : NOW();
    html = `<h2>Add a workout</h2><p class="muted">${m.dk ? fmtDate(parseYmd(m.dk)) : `Every ${MON(m.mi)}`}</p>
      <div class="pick padd">${[...KINDS, 'own'].map(k => `<button data-a="addkind" data-v="${k}" aria-pressed="${m.kind === k}">${KIND[k] || 'Your own'}</button>`).join('')}</div>
      ${m.kind === 'own' ? `<div class="row">
        <label class="fld"><span>Name</span><input id="ow-n" maxlength="60" placeholder="e.g. Climbing"></label>
        <label class="fld"><span>Counts as</span><select id="ow-k">${KINDS.map(k => `<option value="${k}">${KIND[k]}</option>`).join('')}</select></label>
        <label class="fld"><span>Minutes</span><input id="ow-m" inputmode="numeric" placeholder="30"></label>
        <label class="fld"><span>Effort</span><select id="ow-i"><option value="easy">Easy</option><option value="moderate" selected>Moderate</option><option value="hard">Hard</option></select></label>
        <label class="fld"><span>Distance for a swim (${unitP()}, optional)</span><input id="ow-d" inputmode="numeric"></label></div>
        <label class="fld"><span>What to do (optional)</span><textarea id="ow-x" rows="2" maxlength="500"></textarea></label>
        <div class="acts"><button class="btn" data-a="addown">Add</button><button class="btn ghost" data-a="close">Cancel</button></div>`
      : `<div class="list">${CHOICES[m.kind].map(k => { const b = bodyOf({ c: k }, c, D); return `<button class="srow g-${b.kind}" data-a="addpick" data-v="${k}">${ico(b.kind)}<span class="sx"><b>${esc(MIX_NAME[k] || b.title)}</b><small>${MIX[k] ? (m.dk ? `This week: ${esc(b.title)} · ${fmtMin(b.min)}` : 'Changes weekly') : meta(b)}</small></span></button>`; }).join('')}</div>
        <div class="acts"><button class="btn ghost" data-a="close">Cancel</button></div>`}`;
  } else if (m.type === 'reset') {
    html = `<h2>Reset everything?</h2><p>${`This deletes every week, log and setting ${Sync.state.email ? 'on all your signed-in devices' : 'in this browser'}.`} Copy a backup first if you might want it.</p><div class="acts"><button class="btn danger" data-a="reset-yes">Delete all data</button><button class="btn ghost" data-a="close">Cancel</button></div>`;
  }
  box.innerHTML = `<div class="sheet ${box.hidden ? 'in-open' : ''}" role="dialog" aria-modal="true">${html}</div>`;
  box.hidden = false; document.body.classList.add('lock');
}

// ---------- routing ----------
// In a workout the bottom bar shows that workout's numbers and clock; elsewhere it shows the week.
const STALE = 3 * 36e5; // a clock untouched for 3 h belongs to an earlier visit
const isLive = s => s.status === 'planned' && !!s.started && Date.now() - Math.max(s.started, s.clock?.at || 0) < STALE;
const routeId = () => location.hash.startsWith('#w-') ? location.hash.slice(3) : null;
const setsLogged = s => s.ex.reduce((a, e) => a + Array.from({ length: e.sets }, (_, i) => +s.log?.ex?.[e.k]?.sets?.[i]?.r > 0).filter(Boolean).length, 0);
const setsTotal = s => s.ex.reduce((a, e) => a + e.sets, 0);
function restartClock(s) { s.started = Date.now(); delete s.first; delete s.clock; }
function beginWorkout(id) {
  const [w, s] = findS(id);
  if (!s || s.status !== 'planned' || isLive(s) || ymd(dateOf(w, s.day)) !== todayKey()) return;
  restartClock(s); commit(w);
}
function workoutCells(w, s) {
  const l = s.log || {}, str = lifts(s), cell = (k, v) => `<div><small>${k}</small><b>${v}</b></div>`;
  const clock = `<button id="bar-clock" class="clock" data-a="clock-reset" data-id="${s.id}" title="Tap to restart the timer"><small>Timer</small><b>0:00</b></button>`;
  if (isDone(s)) return [str ? cell('Sets done', `${setsLogged(s)}/${setsTotal(s)}`) : s.kind === 'swim' ? (+l.dist || s.dist ? cell('Distance', `${num(+l.dist || s.dist)} ${unitP()}`) : '') : '',
    cell('Time', +l.min ? fmtMin(+l.min) : '–'), ...(s.kind === 'mobility' ? [] : [cell('Avg HR', l.hr || '–'), cell('Effort', l.rpe ? `${l.rpe}/10` : '–')])].join('');
  if (str) {
    const dk = ymd(dateOf(w, s.day));
    let reps = 0;
    for (const e of s.ex) if (!EX[e.id].type) { const r = target(e, D, dk, w.ph?.deload).r; for (let i = 0; i < e.sets; i++) if (!(+s.log?.ex?.[e.k]?.sets?.[i]?.r > 0)) reps += r; }
    return cell('Sets left', setsTotal(s) - setsLogged(s)) + cell('Reps left', reps) + clock;
  }
  if (s.kind === 'mobility') return cell('Drills', s.secs.flatMap(x => x.it).length) + cell('Planned', fmtMin(s.min)) + clock;
  const z = s.zone.match(/\{z(\d)\}/), goal = z ? zoneTxt(+z[1]).slice(1, -1) : (s.zone.match(/RPE [\d–]+/) || [cap(s.int)])[0];
  return (s.kind === 'swim' && s.dist ? cell('Distance', `${num(s.dist)} ${unitP()}`) : '') + cell('Planned', fmtMin(s.min))
    + (goal.endsWith(' bpm') ? cell('Target bpm', goal.slice(0, -4)) : cell('Target', goal)) + clock;
}
function tickBar() {
  const id = routeId(), el = $('#bar-clock'); if (!id || !el) return;
  const s = findS(id)[1]; if (!s) return;
  // A workout opened on another day still gets a running timer, kept in memory so browsing changes nothing
  const live = isLive(s), c = live ? s.clock : null, at = c?.at || (live ? s.started : (ui.peek[id] = ui.peek[id] || Date.now()));
  const sec = Math.max(0, (Date.now() - at) / 1000), rest = c?.rest;
  el.querySelector('b').textContent = sec >= 3600 ? `${Math.floor(sec / 3600)}:${pad(Math.floor(sec / 60) % 60)}:${pad(Math.floor(sec % 60))}` : clockTxt(sec);
  if (s.kind === 'strength') {
    el.querySelector('small').textContent = c?.next ? 'Next move' : rest ? `Rest ${clockTxt(rest)}` : 'Timer';
    el.classList.toggle('over', !!rest && sec >= rest);
    if (rest && sec >= rest && sec < rest + 2 && ui.buzzed !== c.at) { ui.buzzed = c.at; try { navigator.vibrate?.(300); } catch (er) { } }
  }
}
setInterval(tickBar, 250);
function statusBar() {
  const id = routeId(), [ww, s] = id ? findS(id) : [], el = $('#status');
  document.body.classList.toggle('inwk', !!s);
  el.className = s ? `status wk g-${s.kind}` : 'status';
  const sum = $('#status-sum');
  if (sum) {
    sum.hidden = !s;
    if (s) { const v = volume(ww); sum.innerHTML = `<span><b>${esc(s.title)}</b> · ${esc(fmtDate(dateOf(ww, s.day), { weekday: 'long', month: 'short', day: 'numeric' }))}</span><span>${esc(phaseLabel(ww.ph))}</span><span class="r">This week: ${v.sessions[0]}/${v.sessions[1]} done</span>`; }
  }
  if (s) { el.innerHTML = `<a class="bk" href="#today" aria-label="Back to Today">‹</a>${workoutCells(ww, s)}`; tickBar(); return; }
  const w = D.weeks[curKey()];
  if (!w || !D.settings.setup) { el.innerHTML = '<span>Tempo</span>'; return; }
  const v = volume(w);
  el.innerHTML = `<span>${esc(phaseLabel(w.ph))}</span><span class="r">This week: ${v.sessions[0]}/${v.sessions[1]} done</span>`;
}
// anim: 'open' | 'back' | 'left' | 'right' plays a short entrance; re-renders in place pass nothing
function render(anim) {
  ensureCurrent();
  ui.charts = [];
  const h = location.hash.slice(1) || 'today';
  let html, tab = h;
  if (h.startsWith('day-')) { html = viewDay(h.slice(4)); tab = h.slice(4) === todayKey() ? 'today' : 'plan'; }
  else if (h.startsWith('w-')) { beginWorkout(h.slice(2)); html = viewWorkout(h.slice(2)); tab = 'today'; }
  else if (h === 'plan') html = viewPlan();
  else if (h === 'training') { html = viewTraining(); tab = 'plan'; }
  else if (h === 'build') { html = viewBuild(); tab = 'plan'; }
  else if (h === 'progress') html = viewProgress();
  else if (h === 'prefs') html = viewPrefs();
  else { html = viewToday(); tab = 'today'; }
  main.innerHTML = html;
  // A host may add its own parts to the page (Orbit's Garmin cards on Progress)
  window.TEMPO_HOSTED?.rendered?.();
  fitToday();
  if (anim) main.firstElementChild.classList.add('in-' + anim);
  document.querySelectorAll('.nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + tab));
  statusBar();
  drawCharts();
  renderModal();
}
new ResizeObserver(fitToday).observe(main); // also when a host puts the page on screen
document.fonts?.ready.then(fitToday);
const TABS = ['today', 'plan', 'progress', 'prefs'];
function direction(from, to) {
  const depth = h => h.startsWith('w-') || h === 'build' ? 2 : h.startsWith('day-') || h === 'training' ? 1 : 0, a = depth(from), b = depth(to);
  if (a !== b) return b > a ? 'open' : 'back';
  if (b === 2 && [from, to].every(h => h.startsWith('w-'))) return (findS(to.slice(2))[1]?.ord ?? 0) >= (findS(from.slice(2))[1]?.ord ?? 0) ? 'right' : 'left';
  if (b === 1) return to >= from ? 'right' : 'left'; // day-2026-12-24: dates sort as text
  return TABS.indexOf(to) >= TABS.indexOf(from) ? 'right' : 'left';
}
let lastHash = location.hash;
addEventListener('hashchange', () => {
  if (location.hash === lastHash) return;
  const dir = direction(lastHash.slice(1) || 'today', location.hash.slice(1) || 'today');
  lastHash = location.hash; ui.modal = null; ui.ahead = false;
  render(dir); main.scrollTop = 0; main.focus({ preventScroll: true });
});
const go = hash => { if (location.hash === '#' + hash) render(); else location.hash = hash; };

// ---------- actions ----------
// Puts the workout chosen in the "Add a workout" box where it was asked for
function addChosen(e) {
  const { dk, mi } = ui.modal;
  ui.modal = null;
  if (!dk) { const days = ownDays(); days[mi].push(e); saveOwn(days); return; }
  const d = parseYmd(dk), w = getWeek(weekKeyOf(d)), s = addWorkout(w, dayIdx(d), e, D);
  commit(w); render(); toast(`${s.title} added`);
}
function setStatus(id, status) { const [w, s] = findS(id); s.status = status; if (status === 'planned') { delete s.started; delete s.first; delete s.clock; } commit(w); refreshFrom(curKey()); render(); }
// Copies whatever is in the log form onto the session. Runs on every keystroke, so leaving mid-workout loses nothing.
function readLog(s) {
  const l = s.log || {}, num = (id, f) => { const e = document.getElementById(id); if (e) l[f] = +e.value.trim() || null; };
  num('lg-min', 'min'); num('lg-hr', 'hr'); num('lg-dist', 'dist');
  const n = document.getElementById('lg-notes'); if (n) l.notes = n.value.trim();
  s.log = l;
}
function saveDraft() {
  const [w, s] = routeId() ? findS(routeId()) : [];
  if (s) { readLog(s); commit(w); statusBar(); }
}
function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, 2600); }

document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b) { if (e.target.id === 'modal') { ui.modal = null; renderModal(); } return; }
  const a = b.dataset.a, id = b.dataset.id;
  e.preventDefault();
  if (a === 'mo') { const n = new Date(), [y, m] = (ui.month || `${n.getFullYear()}-${n.getMonth() + 1}`).split('-').map(Number), d = +b.dataset.d, x = d ? new Date(y, m - 1 + d, 1) : n; ui.month = `${x.getFullYear()}-${pad(x.getMonth() + 1)}`; render(d < 0 ? 'left' : 'right'); }
  else if (a === 'ahead') { 
    // Only this box is replaced and the page stays where it was: iPhones can jump to the top when a page is drawn again
    const at = main.scrollTop, page = main.firstElementChild;
    ui.ahead = !ui.ahead;
    main.querySelector('.glance').outerHTML = glance(ensureCurrent());
    fitToday();
    main.querySelector('[data-a="ahead"]').focus({ preventScroll: true });
    const hold = () => {
      if (main.scrollTop === at) return;
      main.scrollTop = at;
      const short = at - main.scrollTop; // the other week is shorter
      if (short > 0) { page.style.minHeight = `${page.offsetHeight + short}px`; main.scrollTop = at; }
    };
    hold(); requestAnimationFrame(hold);
  }
  else if (a === 'plan-to') { const d = parseYmd(b.dataset.k); ui.month = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; location.hash = 'plan'; }
  else if (a === 'setup-done') { D.settings.setup = true; touch('core'); render(); }
  else if (a === 'logopen') { ui.logOpen[id] = true; render(); document.getElementById('log')?.scrollIntoView({ block: 'start' }); }
  else if (a === 'useplan') { setSetting('plan', b.dataset.v); toast(`Training for: ${PLANS[planOf(D)].name}`); go(D.settings.setup ? 'plan' : 'today'); }
  else if (a === 'copyplan') {
    // Your own plan may hold work: it's only replaced once you say so
    if (D.settings.own && b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Replace your own plan with this?'; return; }
    setSetting('own', ownFrom(b.dataset.v, D)); go('build');
  }
  else if (a === 'badd') { ui.modal = { type: 'add', mi: +b.dataset.d, kind: 'swim' }; renderModal(); }
  else if (a === 'addw') { ui.modal = { type: 'add', dk: b.dataset.d, kind: 'swim' }; renderModal(); }
  else if (a === 'addkind') { ui.modal.kind = b.dataset.v; renderModal(); }
  else if (a === 'addpick') addChosen({ c: b.dataset.v });
  else if (a === 'addown') {
    const v = f => document.getElementById(`ow-${f}`).value.trim(), min = Math.round(+v('m')) || 30, dist = Math.round(+v('d')) || 0;
    if (!v('n')) { toast('Give it a name'); document.getElementById('ow-n').focus(); return; }
    addChosen({ own: { k: v('k'), n: v('n'), m: clampI(min, 1, 600), i: v('i'), ...(v('k') === 'swim' && dist > 0 ? { d: dist } : {}), ...(v('x') ? { x: v('x') } : {}) } });
  }
  else if (a === 'bopt' || a === 'bup' || a === 'bdel') {
    const days = ownDays(), day = days[+b.dataset.d], i = +b.dataset.i;
    if (a === 'bdel') day.splice(i, 1);
    else if (a === 'bup') [day[i - 1], day[i]] = [day[i], day[i - 1]];
    else if (day[i].o) delete day[i].o; else day[i].o = 1;
    const at = main.scrollTop; saveOwn(days); main.scrollTop = at;
  }
  else if (a === 'dropw') { const [w] = findS(id); if (dropSession(w, id)) { render(); toast('Removed'); } }
  else if (a === 'skip') setStatus(id, 'skipped');
  else if (a === 'undo') setStatus(id, 'planned');
  else if (a === 'complete') { const [w, s] = findS(id); readLog(s); s.log.at = s.log.at || Date.now(); s.status = b.dataset.m === '1' ? 'modified' : 'done'; commit(w); refreshFrom(curKey()); toast('Saved. Nice work.'); go('today'); }
  else if (a === 'pick') { const [w, s] = findS(id); s.log = s.log || {}; s.log[b.dataset.f] = +b.dataset.v; commit(w); statusBar(); b.parentElement.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); }
  else if (a === 'ease') { easeSession(id); render(); toast('Eased for today'); }
  else if (a === 'restore') {
    const [w, s] = findS(id); if (!s.orig) return;
    const { day, ord, moved } = s, o = s.orig;
    Object.keys(s).forEach(k => delete s[k]); Object.assign(s, o, { day, ord, moved, status: 'planned', log: null });
    commit(w); render(); toast('Original session restored');
  }
  else if (a === 'ord') { const [w, s] = findS(id); const ss = daySess(w, s.day), i = ss.indexOf(s), o = ss[i - 1]; if (o) { [s.ord, o.ord] = [o.ord, s.ord]; s.moved = o.moved = true; commit(w); render(); } }
  else if (a === 'fit') { ui.modal = { type: 'fit', id, pick: null, all: false }; ui.modal.pick = swapOptions(...findS(id))[0]?.o.id || null; renderModal(); }
  else if (a === 'fitpick') { ui.modal.pick = b.dataset.v; renderModal(); }
  else if (a === 'fitall') { ui.modal.all = true; renderModal(); }
  else if (a === 'fitconfirm') { const [w, s] = findS(ui.modal.id), o = w.sessions.find(x => x.id === ui.modal.pick); pairFn(s.id, o.id)(w); commit(w); ui.modal = null; render(); toast(`${o.title} is now on ${dayName(o.day)}`); }
  else if (a === 'move') { ui.modal = { type: 'move', id, to: null }; renderModal(); }
  else if (a === 'swapday') { ui.modal = { type: 'swap', k: b.dataset.k, d: +b.dataset.d, to: null }; renderModal(); }
  else if (a === 'day') { ui.modal.to = +b.dataset.v; renderModal(); }
  else if (a === 'confirm') {
    const m = ui.modal;
    if (m.type === 'move') { const [w] = findS(m.id); moveFn(m.id, m.to)(w); commit(w); toast(`Moved to ${dayName(m.to)}`); }
    else { const w = getWeek(m.k); swapFn(m.d, m.to)(w); commit(w); toast(`${dayName(m.d)} and ${dayName(m.to)} swapped`); }
    ui.modal = null; render();
  }
  else if (a === 'sub') { ui.modal = { type: 'sub', id }; renderModal(); }
  else if (a === 'subpick') {
    const [w, s] = findS(ui.modal.id), nb = build(b.dataset.v, ctxOf(w, D), D);
    const keep = { id: s.id, slot: s.slot, day: s.day, ord: s.ord, moved: s.moved, optional: s.optional, status: 'planned', log: null };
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
  else if (a === 'clock-reset') { const [w, s] = findS(id); 
    if (!isLive(s)) ui.peek[id] = Date.now();
    else {
      if (s.kind === 'strength') s.clock = { at: Date.now(), rest: s.ex.find(e => Array.from({ length: e.sets }, (_, i) => i).some(i => !(+s.log?.ex?.[e.k]?.sets?.[i]?.r > 0)))?.rest ?? null };
      else s.started = Date.now();
      commit(w);
    }
    tickBar();
  }
  else if (a === 'useclock') {
    // Count at most 10 min either side of the logged sets, in case the page was open long before or after
    const s = findS(id)[1], end = s.clock?.at || s.first;
    $('#lg-min').value = Math.max(1, Math.round((Math.min(Date.now(), end + 6e5) - Math.max(s.started, s.first - 6e5)) / 60000)); saveDraft();
  }
  else if (a === 'exswap') {
    const [w, s] = findS(id), e = s.ex.find(x => x.k === b.dataset.k);
    e.id = b.dataset.x; s.custom = true;
    if (s.log?.ex?.[e.k]) delete s.log.ex[e.k];
    D.exSubs[`${w.ph.block}:${e.k}`] = e.id; touch('core');
    commit(w); render(); toast(`Swapped to ${EX[e.id].n} for the rest of this block`);
  }
  else if (a === 'export') {
    const txt = JSON.stringify(D);
    $('#data-x').innerHTML = `<label class="fld"><span>Backup</span><textarea rows="4" readonly>${esc(txt)}</textarea></label>`;
    (navigator.clipboard?.writeText(txt) || Promise.reject()).then(() => toast('Backup copied'), () => toast('Select the text below and copy it'));
  }
  else if (a === 'import-open') { $('#data-x').innerHTML = `<label class="fld"><span>Paste a backup</span><textarea id="imp" rows="4"></textarea></label><button class="btn" data-a="import">Restore</button>`; }
  else if (a === 'import') {
    try { const d = JSON.parse($('#imp').value); if (!d.settings || !d.weeks) throw 0; replaceAll(withDefaults({ ...d, settings: { ...d.settings, setup: true } })); migrate(); touch('core'); toast('Restored'); render(); }
    catch (er) { toast('That does not look like a backup from Tempo'); }
  }
  else if (a === 'signin') { toast('Opening Google…'); Sync.signIn().catch(() => toast('Could not reach Google. Check your connection.')); }
  else if (a === 'signout') Sync.signOut().then(() => { render(); toast('Signed out. Your plan stays on this device.'); }, () => toast('Could not sign out. Try again.'));
  else if (a === 'reset') { ui.modal = { type: 'reset' }; renderModal(); }
  else if (a === 'reset-yes') { replaceAll(defaults()); ui.modal = null; ui.month = null; go('today'); toast('All data reset'); }
});

function saveSet(sid, k, i) {
  const [w, s] = findS(sid), e = s.ex.find(x => x.k === k), prev = s.log?.ex?.[k]?.sets || [], was = +prev[i]?.r > 0;
  const el = f => document.querySelector(`[data-set="${sid}|${k}|${i}|${f}"]`), t = target(e, D, ymd(dateOf(w, s.day)), w.ph?.deload);
  const now = +el('r').value > 0;
  // First reps of a set: reuse the weight from the set before, or the target, unless one was typed
  if (now && !was && el('w').value === '') el('w').value = prev[i - 1]?.w ?? t.w ?? '';
  const st = {};
  for (const f of ['w', 'r', 'rir']) if (el(f).value !== '') st[f] = el(f).value;
  s.log = s.log || { ex: {} }; s.log.ex = s.log.ex || {};
  const le = s.log.ex[k] = s.log.ex[k] || { id: e.id, sets: [] };
  le.id = e.id; le.tr = le.tr ?? t.r; le.tw = le.tw ?? t.w; le.sets[i] = st;
  el('r').closest('.set').classList.toggle('ok', now);
  if (now && !was && s.status === 'planned') {
    if (!isLive(s)) restartClock(s);
    const nx = s.ex[s.ex.indexOf(e) + 1], next = !!e.ss && nx?.ss === e.ss && i < nx.sets && !(+s.log.ex[nx.k]?.sets?.[i]?.r > 0);
    s.first = s.first || Date.now();
    s.clock = { at: Date.now(), next, rest: next || setsLogged(s) === setsTotal(s) ? null : e.rest };
  }
  commit(w); statusBar();
}
// Everything saves as it is typed: phones do not always report a finished field when you leave the page.
// Typing reps also restarts the rest timer.
document.addEventListener('input', e => {
  const p = e.target.dataset.set?.split('|');
  if (p) saveSet(p[0], p[1], +p[2]); else if (e.target.id?.startsWith('lg-')) saveDraft();
});
// Phones can skip an input event (autofill, the keyboard's own suggestions); leaving a set field
// redraws the counts from what is saved so they are never left behind.
document.addEventListener('focusout', e => { if (e.target.dataset?.set) statusBar(); });
// And once more when the app is put away or closed, and when a field is left: whatever is in the log is kept
// even when the phone skipped an input event (autofill, its keyboard's suggestions) and Save was never pressed.
document.addEventListener('change', e => { if (e.target.id?.startsWith('lg-')) saveDraft(); });
addEventListener('pagehide', () => { if (document.getElementById('log')) saveDraft(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && document.getElementById('log')) saveDraft(); });
document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.set) { const [sid, k, i] = el.dataset.set.split('|'); saveSet(sid, k, +i); }
  else if (el.dataset.poor) { const [sid, k] = el.dataset.poor.split('|'), [w, s] = findS(sid), ex = s.ex.find(x => x.k === k); s.log = s.log || { ex: {} }; s.log.ex = s.log.ex || {}; const le = s.log.ex[k] = s.log.ex[k] || { id: ex.id, sets: [] }; le.poor = el.checked; commit(w); }
  else if (el.id === 'lift-pick') { ui.lift = el.value; render(); }
  else if (el.id?.startsWith('pf-')) {
    if (setSetting(el.id.slice(3), el.value) && D.settings.setup) { render(); toast('Saved'); }
  }
});

// The day weeks start on. Inside Orbit it follows Orbit's setting instead.
const weekStartField = st => `<label class="fld"><span>Weeks start on</span><select id="pf-weekStart"><option value="1" ${st.weekStart !== 0 ? 'selected' : ''}>Monday</option><option value="0" ${st.weekStart === 0 ? 'selected' : ''}>Sunday</option></select></label>`;
function setSetting(f, v) {
  // The plan starts on the day you pick, and workouts before it in that week are left out.
  if (f === 'start') { if (!v) return false; v = ymd(parseYmd(v)); }
  if (f === 'weekStart') {
    v = +v === 0 ? 0 : 1;
    if (v === (D.settings.weekStart === 0 ? 0 : 1)) return false;
    D.settings.weekStart = v; D.t[setKey(f)] = Date.now();
    realign(D); refreshFrom(curKey()); ui.month = null;
    return true;
  }
  if (f === 'deloadEvery' || f === 'runsPerWeek') v = +v;
  if (f === 'plan') {
    if (!PLANS[v] || v === planOf(D)) return false;
    // Your own starts as a copy of the plan you have
    if (v === 'own' && !D.settings.own) { D.settings.own = ownFrom(planOf(D), D); touch(setKey('own')); }
  }
  D.settings[f] = v; touch(setKey(f));
  if (['start', 'deloadEvery', 'runsPerWeek', 'plan'].includes(f) || (f === 'own' && planOf(D) === 'own')) refreshFrom(curKey());
  return true;
}

// ---------- boot ----------
// v1: run/walk levels. v2: easy bike on Thursday. v3: plans do not learn from logs. Rebuild planned sessions from this week on.
function migrate() {
  const v = D.v || 1;
  if (v < 4) {
    D.v = 4;
    if (v < 2) { D.settings.setup = true; delete D.settings.runLevel; delete D.settings.thirdRun; D.settings.runsPerWeek = D.settings.runsPerWeek || 3; }
    refreshFrom(curKey()); touch('core');
  }
}
migrate();
render();

// ---------- sync ----------
// New data from another device is drawn once you are not in the middle of something
let stale = false;
const typing = () => { const el = document.activeElement; return !!el && main.contains(el) && el.matches('input,select,textarea'); };
function redraw() {
  if (ui.modal || typing()) { stale = true; return; }
  stale = false;
  const at = main.scrollTop; render(); main.scrollTop = at;
}
setInterval(() => { if (stale) redraw(); }, 1000);
let wasEmail = '';
const statusWatchers = new Set();
Sync.start(() => {
  const el = $('#sync-x'); if (el) el.innerHTML = syncText();
  if (Sync.state.email !== wasEmail) { wasEmail = Sync.state.email; redraw(); }
  statusWatchers.forEach(f => f());
}, () => { if (phaseFor(curKey(), D)) refreshFrom(curKey()); redraw(); });

// iOS can leave the page shifted after the keyboard closes or the app comes back from the background.
// The page itself never scrolls (only #main does), so putting it back at 0,0 is always right.
const settle = () => { if (!document.hidden) { scrollTo(0, 0); tickBar(); } };
document.addEventListener('visibilitychange', settle);
addEventListener('pageshow', settle);
document.addEventListener('focusout', () => setTimeout(() => { if (!document.activeElement?.matches('input,select,textarea')) settle(); }, 50));
let shownDay = todayKey();
setInterval(() => { if (todayKey() !== shownDay) { shownDay = todayKey(); render(); } }, 60000);
if (!window.TEMPO_HOSTED && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => { });

// ---------- for the Life Dashboard ----------
// Tempo runs inside the dashboard, which reads and ticks workouts through this. Nothing here is used by Tempo itself.
function plain(t) { return String(t).replace(/\{z(\d)\}/g, (_, n) => zoneTxt(+n)).replace(/\{u\}/g, unitP()); }
function steps(w, s) {
  if (!lifts(s)) return s.secs.map(x => ({ name: x.n, detail: plain(x.it[0]) }));
  return s.ex.map(e => {
    const t = target(e, D, ymd(dateOf(w, s.day)), w.ph?.deload);
    return { name: EX[e.id].n, detail: `${e.sets} × ${t.r}${EX[e.id].type === 'time' ? ' s' : EX[e.id].type === 'carry' ? ` ${unitP()}` : ''}${t.w ? ` at ${t.w} ${unitW()}` : ''}` };
  });
}
// Inside the dashboard, its settings page has Tempo's options too.
if (window.TEMPO_HOSTED?.openSettings) document.addEventListener('click', e => {
  if (!e.target.closest?.('a[href="#prefs"]')) return;
  e.preventDefault(); e.stopPropagation();
  window.TEMPO_HOSTED.openSettings();
}, true);
window.TempoApp = {
  sync: Sync.state,
  check: Sync.run,
  redraw,
  isSetUp: () => D.settings.setup,
  onChange(fn) { onSave.add(fn); statusWatchers.add(fn); },
  // The sessions of a day, in order. Skipped ones are left out.
  on(date) {
    const day = parseYmd(date), k = weekKeyOf(day);
    if (!phaseFor(k, D)) return [];
    const w = k < curKey() ? D.weeks[k] : getWeek(k);
    return !w ? [] : daySess(w, dayIdx(day)).filter(s => s.status !== 'skipped').map(s => ({
      id: s.id, kind: s.kind, title: s.title, done: isDone(s), optional: !!s.optional,
      minutes: (isDone(s) && +s.log?.min) || s.min, planned: s.min, recorded: s.log?.rec || null, loggedMin: +s.log?.min || null, loggedHr: +s.log?.hr || null, amount: amount(s), steps: steps(w, s),
      intensity: s.int, eased: s.mod === 'easier',
    }));
  },
  settings: () => ({ ...D.settings }),
  // The plans to choose from (setSetting 'plan'), and the one in use
  plans: () => Object.entries(PLANS).map(([id, p]) => ({ id, name: p.name })),
  plan: () => planOf(D),
  // This week's "How recovered do you feel?" (1 Fresh to 5 Drained, null until answered); null before the plan starts
  recovery() { const w = D.settings.setup && ensureCurrent(); return w ? { week: w.key, answer: D.checkins[w.key]?.fatigue ?? null } : null; },
  setRecovery(v) { const w = D.settings.setup && ensureCurrent(); if (!w || !(+v >= 1 && +v <= 5)) return; D.checkins[w.key] = { fatigue: +v }; touch('core'); redraw(); },
  // Orbit's week start: 0 Sunday, 1 Monday
  setWeekStart(ws) { if (setSetting('weekStart', ws)) redraw(); },
  // The easier version Tempo offers on low-energy days ("Make easier")
  ease(id) { if (easeSession(id)) redraw(); },
  setSetting(f, v) { if (setSetting(f, v)) redraw(); },
  // A workout a watch recorded: ticks it off and fills in what its log is missing (time, heart rate, a swim's
  // distance in pool units), also if you had ticked it already. What you typed yourself is kept, unless replace says
  // the log holds another workout's numbers. rec.id is remembered, so a recording only ever counts for one workout.
  logDone(id, rec = {}, replace = false) {
    const [w, s] = findS(id);
    if (!s) return false;
    const l = s.log = s.log || {}, put = (f, v, over) => { if ((over || !(+l[f] > 0)) && +v > 0) l[f] = Math.round(+v); };
    put('min', rec.min, replace); put('hr', rec.hr, replace);
    if (s.kind === 'swim' && +rec.meters > 0) {
      const yd = D.settings.punit === 'yd';
      // Filled in as metres, before pools were in yards
      const old = yd && !l.rec && +l.dist === Math.round(rec.meters);
      put('dist', yd ? rec.meters / 0.9144 : rec.meters, replace || old);
    }
    if (rec.id) l.rec = String(rec.id);
    l.at = l.at || Date.now(); if (!isDone(s)) s.status = 'done'; commit(w, !replace); refreshFrom(curKey()); redraw();
    return true;
  },
  setDone(id, done) {
    const [w, s] = findS(id);
    if (!s || isDone(s) === done) return;
    if (done) { s.log = s.log || {}; s.log.at = s.log.at || Date.now(); s.status = 'done'; commit(w); refreshFrom(curKey()); redraw(); return; }
    // Unticking a workout that was only ticked leaves nothing behind
    if (s.log && Object.keys(s.log).every(k => k === 'at' || s.log[k] == null)) s.log = null;
    setStatus(id, 'planned');
  },
};
}
