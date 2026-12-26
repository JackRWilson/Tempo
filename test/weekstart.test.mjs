// Run with: node --test
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const code = ['library', 'engine', 'store'].map(f => readFileSync(new URL(`../js/${f}.js`, import.meta.url), 'utf8')).join('\n')
let clock = Date.now()
function device(initial) {
  const items = new Map(initial ? [['tempo.v1', JSON.stringify(initial)]] : [])
  const storage = { getItem: k => items.get(k) ?? null, setItem: (k, v) => items.set(k, v) }
  const FakeDate = class extends Date { static now() { return ++clock } }
  return new Function('localStorage', 'navigator', 'Date', `${code}
    return {
      get data() { return D },
      key: () => weekKeyOf(new Date()),
      setUp(start) { D.settings.start = start; D.settings.setup = true; touch('core') },
      week(k) { const w = D.weeks[k] || generateWeek(k, D); D.weeks[k] = w; saveDerived(); return w },
      done(id) { for (const w of Object.values(D.weeks)) for (const s of w.sessions) if (s.id === id) { s.status = 'done'; s.log = { min: 30 }; saveWeek(w) } },
      weekStart(v) { D.settings.weekStart = v; D.t.core = Date.now(); realign(D); saveDerived() },
      merge(other) { D = mergeData(D, withDefaults(JSON.parse(JSON.stringify(other.data)))); saveDerived(); return this },
      all() { return Object.values(D.weeks).flatMap(w => w.sessions.map(s => ({ ...s, date: ymd(addDays(parseYmd(w.key), s.day)), key: w.key }))) },
      phase: k => phaseFor(k, D),
      gen: k => generateWeek(k, D),
      dayName, weekKeyOf, parseYmd,
    }`)(storage, {}, FakeDate)
}
const copy = d => device(JSON.parse(JSON.stringify(d.data)))
const dow = s => new Date(...s.split('-').map((n, i) => +n - (i === 1 ? 1 : 0))).getDay()

test('weeks start on Monday by default, and on Sunday when chosen', () => {
  const a = device()
  assert.equal(dow(a.weekKeyOf(new Date(2026, 11, 25))), 1)
  a.weekStart(0)
  assert.equal(dow(a.weekKeyOf(new Date(2026, 11, 25))), 0)
  assert.equal(a.dayName(0), 'Sunday')
})

test('every workout keeps its weekday whichever day the week starts on', () => {
  const a = device(); a.setUp('2026-11-30')
  const mon = a.gen('2026-12-07').sessions.map(s => [s.slot, dow(s.id.slice(0, 10)) + s.day])
  a.weekStart(0)
  const sun = a.gen('2026-12-06').sessions.map(s => [s.slot, dow(s.id.slice(0, 10)) + s.day])
  const byMon = Object.fromEntries(mon.map(([k, d]) => [k, d % 7])), bySun = Object.fromEntries(sun.map(([k, d]) => [k, d % 7]))
  assert.deepEqual(bySun, byMon)
})

test('nothing is planned before the start day', () => {
  const a = device(); a.setUp('2026-12-10') // a Thursday
  const w = a.gen('2026-12-07')
  assert.ok(w.sessions.length > 0)
  for (const s of w.sessions) assert.ok(s.day >= 3, `${s.slot} on day ${s.day}`)
  assert.equal(a.phase('2026-12-07').gi, 0)
})

test('changing the week start regroups weeks and keeps what was done', () => {
  const a = device(); a.setUp('2026-11-30')
  const w = a.week('2026-12-07'), sunday = w.sessions.find(s => s.day === 6), monday = w.sessions.find(s => s.day === 0)
  a.done(sunday.id); a.done(monday.id)
  const before = a.all().filter(s => s.status === 'done').map(s => s.date).sort()
  a.weekStart(0)
  const after = a.all()
  assert.deepEqual(after.filter(s => s.status === 'done').map(s => s.date).sort(), before)
  for (const s of after) { assert.equal(dow(s.key), 0); assert.equal(s.id.slice(0, 10), s.key) }
  const ids = after.map(s => s.id); assert.equal(new Set(ids).size, ids.length)
  a.weekStart(1)
  assert.deepEqual(a.all().filter(s => s.status === 'done').map(s => s.date).sort(), before)
})

test('a device that has not switched yet merges into the new weeks', () => {
  const a = device(); a.setUp('2026-11-30')
  const w = a.week('2026-12-07'), first = w.sessions.find(s => s.day === 6)
  const b = copy(a)
  a.weekStart(0)
  b.done(first.id) // still a Monday week there
  a.merge(b)
  const all = a.all()
  for (const s of all) assert.equal(dow(s.key), 0)
  assert.equal(all.filter(s => s.status === 'done').length, 1)
  assert.equal(all.find(s => s.status === 'done').date, '2026-12-13')
  b.merge(a)
  assert.equal(b.data.settings.weekStart, 0)
  for (const s of b.all()) assert.equal(dow(s.key), 0)
})
