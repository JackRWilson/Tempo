// Run with: node --test
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const code = ['library', 'engine', 'store'].map(f => readFileSync(new URL(`../js/${f}.js`, import.meta.url), 'utf8')).join('\n')
/** One browser, on a day of your choice. */
function device(today = '2026-12-09', initial) { // a Wednesday
  const items = new Map(initial ? [['tempo.v1', JSON.stringify(initial)]] : [])
  const storage = { getItem: k => items.get(k) ?? null, setItem: (k, v) => items.set(k, v) }
  let clock = new Date(`${today}T12:00:00`).getTime()
  const FakeDate = class extends Date { constructor(...a) { super(...(a.length ? a : [clock])) } static now() { return ++clock } }
  return new Function('localStorage', 'navigator', 'Date', `${code}
    const key = weekKeyOf(new Date())
    const refresh = () => { for (const w of Object.values(D.weeks)) if (w.key >= key) refreshPlanned(w, D); saveDerived() }
    return {
      get data() { return D }, key, PLANS, CHOICES, EX,
      setUp(start = '2026-12-07') { D.settings.start = start; D.settings.setup = true; touch('core') },
      open() { const w = D.weeks[key] || generateWeek(key, D); refreshPlanned(w, D); w.act = true; D.weeks[key] = w; saveDerived() },
      plan(id, own) { if (own) { D.settings.own = own; touch('set.own') } D.settings.plan = id; touch('set.plan'); refresh() },
      ownFrom: id => ownFrom(id, D),
      week: () => D.weeks[key],
      on: day => D.weeks[key].sessions.filter(s => s.day === day).sort((a, b) => a.ord - b.ord),
      done(id) { const w = D.weeks[key], s = w.sessions.find(x => x.id === id); s.status = 'done'; s.log = { min: 30 }; saveWeek(w); refresh() },
      add(day, e) { const s = addWorkout(D.weeks[key], day, e, D); saveWeek(D.weeks[key]); return s.id },
      drop(id) { return dropSession(D.weeks[key], id) },
      merge(other) { D = mergeData(D, withDefaults(JSON.parse(JSON.stringify(other.data)))); saveDerived(); refresh(); return this },
      gen: k => generateWeek(k, D), title: c => catTitle(c, D), volume, warnings, easier: s => easier(s, ctxOf(D.weeks[key], D), D),
    }`)(storage, {}, FakeDate)
}
const copy = (d, today) => device(today, JSON.parse(JSON.stringify(d.data)))
const titles = list => list.map(s => s.title)

test('every plan makes whole weeks, easier ones too, with no clashes of its own', () => {
  const a = device(); a.setUp()
  for (const id of Object.keys(a.PLANS)) {
    a.plan(id, a.ownFrom('fit'))
    for (let i = 0; i < 12; i++) {
      const w = a.gen(a.key.replace(/.*/, new Date(Date.UTC(2026, 11, 7 + 7 * i)).toISOString().slice(0, 10)))
      assert.ok(w.sessions.length >= 5, id)
      assert.equal(new Set(w.sessions.map(s => s.id)).size, w.sessions.length)
      for (const s of w.sessions) { assert.ok(s.title && s.min > 0 && s.kind, `${id} ${s.slot}`); assert.ok(!JSON.stringify(s).includes('undefined')) }
      if (id !== 'tri') assert.deepEqual(a.warnings(w), [], `${id}, week ${i}`)
    }
  }
})

test('single-sport plans only plan their sport, and strength or mobility', () => {
  const a = device(); a.setUp()
  for (const kind of ['run', 'swim', 'bike']) {
    a.plan(kind)
    const kinds = new Set(a.gen('2026-12-14').sessions.map(s => s.kind))
    assert.ok(kinds.has(kind))
    for (const other of ['run', 'swim', 'bike']) if (other !== kind) assert.ok(!kinds.has(other), `${kind} has ${other}`)
  }
})

test('another plan starts today, and what is done or past stays', () => {
  const a = device(); a.setUp(); a.open()
  const past = titles(a.on(0)), today = a.on(2)
  a.done(today[0].id)
  a.plan('run')
  assert.deepEqual(titles(a.on(0)), past)
  assert.deepEqual(a.on(2).map(s => s.pl), ['tri', 'run'])
  assert.ok(a.week().sessions.filter(s => s.day > 2).every(s => s.pl === 'run'))
  // And once switched, today is locked again.
  const before = titles(a.on(2)); a.plan('run'); assert.deepEqual(titles(a.on(2)), before)
})

test('the plan chosen on one device replaces the old one on the other', () => {
  const a = device(); a.setUp(); a.open()
  const b = copy(a); b.open()
  a.plan('lift'); b.merge(a)
  assert.equal(b.data.settings.plan, 'lift')
  assert.deepEqual(titles(b.on(3)), titles(a.on(3)))
  assert.ok(b.week().sessions.filter(s => s.day >= 2).every(s => s.pl === 'lift'))
  a.merge(b)
  assert.ok(a.week().sessions.filter(s => s.day >= 2).every(s => s.pl === 'lift'))
})

test('a plan of your own, with workouts you write yourself', () => {
  const a = device(); a.setUp(); a.open()
  const own = [[], [], [], [{ c: 'run-tempo' }, { own: { k: 'strength', n: 'Climbing', m: 90 } }], [{ own: { k: 'swim', n: 'Open water', m: 40, d: 1500 }, o: 1 }], [], []]
  a.plan('own', own)
  assert.deepEqual(titles(a.on(3)), ['Tempo run', 'Climbing'])
  assert.equal(a.on(3)[1].min, 90)
  assert.ok(a.on(4)[0].optional)
  const v = a.volume(a.week()); assert.ok(Object.values(v).flat().every(Number.isFinite))
  a.easier(a.on(3)[1])
  // Changing it changes the days ahead.
  a.plan('own', own.with(3, [{ c: 'swim-tech' }]))
  assert.deepEqual(titles(a.on(3)), ['Technique swim'])
})

test('a workout added to a day stays through plan changes, and stays gone once taken out', () => {
  const a = device(); a.setUp(); a.open()
  const id = a.add(3, { c: 'bike-z2' }), b = copy(a)
  a.plan('run')
  assert.ok(a.on(3).some(s => s.id === id))
  assert.ok(!a.drop(a.on(3)[0].id === id ? a.on(4)[0].id : a.on(3)[0].id), 'planned workouts are skipped, not taken out')
  assert.ok(a.drop(id))
  b.merge(a); assert.ok(!b.on(3).some(s => s.id === id))
  a.merge(copy(b)); assert.ok(!a.on(3).some(s => s.id === id))
})

test('every workout to choose from has a name', () => {
  const a = device(); a.setUp()
  for (const c of Object.values(a.CHOICES).flat()) assert.ok(a.title(c), c)
})
