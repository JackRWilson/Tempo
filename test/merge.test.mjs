// Run with: node --test
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const code = ['library', 'engine', 'store'].map(f => readFileSync(new URL(`../js/${f}.js`, import.meta.url), 'utf8')).join('\n')
/** One browser with its own storage. The clock only moves forward, one step per call. */
let clock = Date.now()
function device(initial) {
  const items = new Map(initial ? [['tempo.v1', JSON.stringify(initial)]] : [])
  const storage = { getItem: k => items.get(k) ?? null, setItem: (k, v) => items.set(k, v) }
  const FakeDate = class extends Date { static now() { return ++clock } }
  return new Function('localStorage', 'navigator', 'Date', `${code}
    const key = weekKeyOf(new Date())
    return {
      get data() { return D }, key,
      setUp(start = key) { D.settings.start = start; D.settings.setup = true; touch('core') },
      open() { const w = D.weeks[key] || generateWeek(key, D); refreshPlanned(w, D); w.act = true; D.weeks[key] = w; saveDerived() },
      session: i => D.weeks[key].sessions[i],
      done(i, min = 30) { const s = D.weeks[key].sessions[i]; s.status = 'done'; s.log = { min }; saveWeek(D.weeks[key]) },
      undo(i) { const s = D.weeks[key].sessions[i]; s.status = 'planned'; s.log = null; saveWeek(D.weeks[key]) },
      set(name, value) { D.settings[name] = value; touch(setKey(name)) },
      strength: () => D.weeks[key].sessions.findIndex(s => s.kind === 'strength'),
      lift(i, k, n, set) { const s = D.weeks[key].sessions[i], id = s.ex.find(e => e.k === k).id; s.log = s.log || {}; s.log.ex = s.log.ex || {}; const le = s.log.ex[k] = s.log.ex[k] || { id, sets: [] }; le.sets[n] = set; saveWeek(D.weeks[key]) },
      swap(i, k, id) { const s = D.weeks[key].sessions[i]; s.ex.find(e => e.k === k).id = id; s.custom = true; if (s.log?.ex?.[k]) delete s.log.ex[k]; saveWeek(D.weeks[key]) },
      note(i, f, v) { const s = D.weeks[key].sessions[i]; s.log = { ...s.log, [f]: v }; saveWeek(D.weeks[key]) },
      tick(i, min) { const s = D.weeks[key].sessions[i]; s.status = 'done'; s.log = { ...s.log, min: s.log?.min || min, rec: 'g1' }; saveWeek(D.weeks[key], true) },
      rescue(old) { const f = rescueSets(withDefaults(JSON.parse(JSON.stringify(old.data)))); saveDerived(); return f },
      override(v) { if (v) D.overrides[key] = v; else delete D.overrides[key]; touch('core') },
      checkin(k, v) { D.checkins[k] = { fatigue: v }; touch('core') },
      reset() { replaceAll(defaults()) },
      merge(other, first) { D = mergeData(D, withDefaults(JSON.parse(JSON.stringify(other.data))), first); saveDerived(); return this },
      ahead: other => isAhead(D, other.data),
    }`)(storage, {}, FakeDate)
}
const copy = d => device(JSON.parse(JSON.stringify(d.data)))
const doneIds = d => Object.values(d.data.weeks).flatMap(w => w.sessions).filter(s => s.status === 'done').map(s => s.id).sort()
function pair() { const a = device(); a.setUp(); a.open(); return [a, copy(a)] }

test('workouts finished on two devices in the same week are both kept', () => {
  const [a, b] = pair()
  a.done(0, 41); b.done(3, 52)
  const wanted = [a.session(0).id, b.session(3).id].sort()
  a.merge(b); assert.deepEqual(doneIds(a), wanted)
  b.merge(a); assert.deepEqual(doneIds(b), wanted)
  assert.equal(b.session(0).log.min, 41)
  assert.ok(!a.ahead(b) && !b.ahead(a))
})

test('only the session that changed is stamped', () => {
  const [a] = pair()
  a.done(2)
  assert.deepEqual(Object.keys(a.data.t).filter(k => k !== 'core'), [a.session(2).id])
})

test('the newer change to one session wins, including undoing it', () => {
  const [a, b] = pair()
  a.done(0); b.merge(a); b.undo(0); a.merge(b)
  assert.deepEqual(doneIds(a), [])
})

test('a new device opening the app does not disturb the saved plan', () => {
  const [a] = pair()
  a.done(0); a.done(1)
  const fresh = device(); fresh.open()
  assert.ok(Object.keys(fresh.data.t).length === 0)
  fresh.merge(a, true)
  assert.deepEqual(doneIds(fresh), doneIds(a))
  assert.equal(fresh.data.settings.setup, true)
  assert.ok(!fresh.ahead(a))
})

test('when two separate plans first meet, the one with history keeps its start week', () => {
  const phone = device(); phone.setUp('2026-01-05'); phone.open(); phone.done(0); phone.done(1)
  const laptop = device(); laptop.setUp(); laptop.open()
  phone.merge(laptop, true)
  assert.equal(phone.data.settings.start, '2026-01-05')
  assert.ok(phone.ahead(laptop))
  laptop.merge(phone) // an ordinary sync afterwards agrees
  assert.equal(laptop.data.settings.start, '2026-01-05')
})

test('logs from before sessions had stamps survive a first meeting', () => {
  const old = device(); old.setUp(); old.open(); old.done(4, 77)
  old.data.t = { core: 5, [old.key]: 6 }
  const legacy = copy(old), other = device(); other.setUp(); other.open()
  legacy.merge(other, true); assert.equal(legacy.session(4).log.min, 77)
  other.merge(copy(old), true); assert.equal(other.session(4).log.min, 77)
})

test('a reset reaches other devices and old data does not come back', () => {
  const [a, b] = pair()
  a.done(0); b.merge(a); a.reset(); b.merge(a)
  assert.deepEqual(doneIds(b), [])
  assert.equal(b.data.settings.setup, false)
  assert.deepEqual(doneIds(a.merge(b)), [])
})

test('a workout logged after the reset elsewhere is kept', () => {
  const [a, b] = pair()
  a.reset(); b.done(1); a.merge(b)
  assert.deepEqual(doneIds(a), [b.session(1).id])
})

test('settings and check-ins', () => {
  const [a, b] = pair()
  a.checkin('2026-01-05', 2); b.checkin('2026-01-12', 4); a.override('deload'); b.set('wunit', 'kg')
  a.merge(b)
  assert.equal(a.data.settings.wunit, 'kg')
  assert.deepEqual(Object.keys(a.data.checkins).sort(), ['2026-01-05', '2026-01-12'])
  b.merge(a); assert.deepEqual(b.data.overrides, a.data.overrides)
})

test('a device that has not caught up cannot undo a setting by changing something else', () => {
  const [a, b] = pair()
  a.set('punit', 'm'); b.set('weekStart', 0); b.checkin('2026-01-12', 4)
  for (const d of [copy(a).merge(b), copy(b).merge(a)]) {
    assert.equal(d.data.settings.punit, 'm')
    assert.equal(d.data.settings.weekStart, 0)
  }
  a.merge(b); b.merge(a); assert.ok(!a.ahead(b) && !b.ahead(a))
})

test('pools are in yards until metres is chosen', () => {
  const old = device(); old.setUp(); old.data.settings.punit = 'm'
  const now = copy(old)
  assert.equal(now.data.settings.punit, 'yd')
  now.merge(old); assert.equal(now.data.settings.punit, 'yd')
  now.set('punit', 'm')
  assert.equal(copy(now).data.settings.punit, 'm')
  assert.equal(copy(old).merge(now).data.settings.punit, 'm')
})

test('a day that has arrived keeps its workouts when the plan is worked out again', () => {
  const a = device()
  a.setUp()
  a.open()
  const w = a.data.weeks[a.key]
  const todayIdx = (new Date().getDay() + 6) % 7
  for (const s of w.sessions) s.title = `old ${s.day}`
  a.open()
  for (const s of a.data.weeks[a.key].sessions) {
    if (s.day <= todayIdx) assert.equal(s.title, `old ${s.day}`, `day ${s.day} changed`)
    else assert.notEqual(s.title, `old ${s.day}`, `day ${s.day} should be planned again`)
  }
})

// ---------- one workout changed on two devices ----------
const sets = (d, i, k) => (d.session(i).log?.ex?.[k]?.sets || []).map(z => z && z.r ? `${z.w}x${z.r}@${z.rir}` : '-')
const meet = (a, b) => { a.merge(b); b.merge(a); a.merge(b) }
const settled = (a, b, i) => { assert.deepEqual(a.session(i).log, b.session(i).log); assert.ok(!a.ahead(b) && !b.ahead(a)) }

test('a watch ticking a workout off on a device that has not caught up keeps the sets logged on the phone', () => {
  const [phone, laptop] = pair(), i = phone.strength(), k = phone.session(i).ex[0].k
  phone.lift(i, k, 0, { w: '40', r: '10', rir: '2' }); phone.lift(i, k, 1, { w: '45', r: '8', rir: '1' }); phone.note(i, 'rpe', 7)
  laptop.tick(i, 52)
  meet(laptop, phone)
  for (const d of [phone, laptop]) {
    assert.deepEqual(sets(d, i, k), ['40x10@2', '45x8@1'])
    assert.equal(d.session(i).status, 'done'); assert.equal(d.session(i).log.min, 52); assert.equal(d.session(i).log.rpe, 7)
  }
  settled(phone, laptop, i)
})

test('sets logged before sets had their own times are kept too', () => {
  const [phone, laptop] = pair(), i = phone.strength(), k = phone.session(i).ex[0].k
  phone.lift(i, k, 0, { w: '40', r: '10', rir: '2' }); delete phone.session(i).pt
  laptop.tick(i, 52); delete laptop.session(i).pt
  meet(laptop, phone)
  assert.deepEqual(sets(phone, i, k), ['40x10@2']); assert.deepEqual(sets(laptop, i, k), ['40x10@2'])
})

test('sets of one exercise from two devices come together, and the newer version of a set wins', () => {
  const [a, b] = pair(), i = a.strength(), k = a.session(i).ex[0].k
  a.lift(i, k, 0, { w: '40', r: '10', rir: '2' }); b.merge(a)
  a.lift(i, k, 1, { w: '45', r: '8', rir: '2' }); b.lift(i, k, 0, { w: '42', r: '10', rir: '1' }); b.lift(i, k, 2, { w: '45', r: '6', rir: '0' })
  meet(a, b)
  assert.deepEqual(sets(a, i, k), ['42x10@1', '45x8@2', '45x6@0'])
  settled(a, b, i)
})

test('a set or number you clear stays cleared, and what you typed beats the watch', () => {
  const [a, b] = pair(), i = a.strength(), k = a.session(i).ex[0].k
  a.lift(i, k, 0, { w: '40', r: '10' }); a.note(i, 'hr', 120); a.note(i, 'min', 48); b.merge(a)
  a.lift(i, k, 0, {}); a.note(i, 'hr', null); b.note(i, 'notes', 'hi'); meet(a, b)
  assert.deepEqual(sets(b, i, k), ['-']); assert.equal(b.session(i).log.hr ?? null, null); assert.equal(a.session(i).log.notes, 'hi')
  const [c, e] = pair(); c.note(i, 'min', 48); e.tick(i, 60); meet(c, e)
  assert.equal(c.session(i).log.min, 48); assert.equal(e.session(i).log.min, 48)
})

test('a swapped exercise keeps its sets, and never takes the old exercise’s', () => {
  const [a, b] = pair(), i = a.strength(), e = a.session(i).ex[0], old = e.id, other = 'machine-chest'
  a.swap(i, e.k, other); a.lift(i, e.k, 0, { w: '90', r: '10', rir: '2' }); b.tick(i, 50); meet(a, b)
  assert.equal(b.session(i).ex[0].id, other); assert.deepEqual(sets(b, i, e.k), ['90x10@2'])
  const [c, d] = pair(); c.lift(i, e.k, 0, { w: '40', r: '10' }); d.swap(i, e.k, other); meet(c, d)
  assert.equal(c.session(i).ex[0].id, other); assert.notEqual(old, other); assert.deepEqual(sets(c, i, e.k), [])
  settled(c, d, i)
})

test('sets lost to an old merge come back from an older copy, once and only where there are none', () => {
  const [a, b] = pair(), i = a.strength(), k = a.session(i).ex[0].k
  b.lift(i, k, 0, { w: '40', r: '10' }); delete b.session(i).pt
  a.tick(i, 50)
  assert.equal(a.rescue(b), true); assert.deepEqual(sets(a, i, k), ['40x10@undefined']); assert.equal(a.session(i).status, 'done')
  assert.equal(a.rescue(b), false)
  a.lift(i, k, 0, {}); assert.equal(a.rescue(b), false)
})
