/* Training engine: dates, phases/deloads, session builders, strength progression,
   schedule warnings and volume. Pure functions over the app data object `D`. */

// ---------- dates (always local time) ----------
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
// Weeks begin on the day in settings.weekStart (0 Sunday, 1 Monday); realign() keeps WS in step with it.
let WS = 1;
const weekStartOf = d => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); return addDays(x, -((x.getDay() + 7 - WS) % 7)); };
const weekKeyOf = d => ymd(weekStartOf(d));
const todayKey = () => ymd(new Date());
const dayIdx = d => (d.getDay() + 7 - WS) % 7;
const NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
// The name of a day of the week by its place in the week, and the week's days in order
const dayName = i => NAMES[(i + WS) % 7];
const weekDays = () => NAMES.map((_, i) => dayName(i));
const weeksBetween = (a, b) => Math.round((parseYmd(b) - parseYmd(a)) / 6048e5);

// ---------- phase / deload ----------
function phaseFor(key, D) {
  const start = weekKeyOf(parseYmd(D.settings.start));
  const gi = weeksBetween(start, key);
  if (gi < 0) return null;
  const every = D.settings.deloadEvery || 4;
  let since = 0, block = 1, out;
  for (let i = 0; i <= gi; i++) {
    const k = ymd(addDays(parseYmd(start), i * 7));
    const o = D.overrides[k];
    const deload = o === 'deload' || (o !== 'normal' && since >= every - 1);
    if (i === gi) out = { gi, ri: gi - (block - 1), block, bw: since + 1, deload, every };
    if (deload) { since = 0; block++; } else since++;
  }
  return out;
}
const phaseLabel = p => !p ? 'Not started' : p.deload ? `Block ${p.block} · Deload week` : `Block ${p.block} · Week ${p.bw} · ${p.bw === 1 ? 'Base' : p.bw >= 3 ? 'Peak load' : 'Build'}`;

// ---------- helpers ----------
const pick = (arr, i) => arr[((i % arr.length) + arr.length) % arr.length];
const clampI = (v, a, b) => Math.max(a, Math.min(b, v));
const step = (c, arr) => arr[clampI(c.bw - 1, 0, arr.length - 1)];
const swimMin = (dist, restMin) => Math.round(dist / 100 * 2.1 + restMin);

const RUN_TIPS = ['Treadmill: 1% incline for easy running.', 'Easy means conversational. Let pace float; hold the heart rate.', 'Quick, light steps; avoid overstriding.', 'Tall posture, relaxed shoulders, arms swing front to back.'];
const BIKE_TIPS = ['No power needed: steer by heart rate, cadence and how hard it feels.', 'Note the resistance level you used so you can compare next time.', 'Saddle height: slight knee bend at the bottom of the pedal stroke.'];
const SWIM_TIPS = ['Long body line: head neutral, eyes down.', 'Exhale fully underwater so you only need to inhale when you turn to breathe.', 'Reach long, catch early with a high elbow.'];

// Every builder returns the session body; ids, day and order are added by the week generator.
const B = {};

// ----- swim -----
B['swim-tech'] = c => {
  const d1 = pick(DRILLS, c.gi * 2), d2 = pick(DRILLS, c.gi * 2 + 1);
  const wu = 200, reps = 3;
  const pull = c.gi % 2 === 1;
  const main = pull ? `${reps * 2} × 100 easy freestyle with pull buoy, 15 s rest` : `${reps} × 200 easy freestyle, 20 s rest`;
  const dist = wu + 400 + reps * 200 + 200;
  return { kind: 'swim', title: 'Technique swim', purpose: 'Easy aerobic swimming with drills to make your stroke more efficient.', int: 'easy', zone: 'Easy · RPE 3–4', dist, min: swimMin(dist, 8), eq: 'Pool; pull buoy optional',
    secs: [{ n: 'Warm-up', it: [`${wu} {u} easy freestyle, mix in a little backstroke`] },
      { n: 'Drills', it: [`4 × 50 {u}: 25 drill / 25 swim, 15 s rest. Drill: ${d1[0]} (${d1[1]})`, `4 × 50 {u}: 25 drill / 25 swim, 15 s rest. Drill: ${d2[0]} (${d2[1]})`] },
      { n: 'Main set', it: [main, 'Carry the drill feel into every length'] },
      { n: 'Cool-down', it: ['200 {u} easy choice of stroke'] }],
    tips: SWIM_TIPS, alt: 'Short on time: drills plus 2 × 200 easy.' };
};
B['swim-threshold'] = c => {
  const n = c.deload ? 6 : clampI(step(c, [8, 9, 10]) + (c.block >= 3 ? 1 : 0), 6, 10);
  const fast = c.deload ? 0 : 4, dist = 300 + 200 + n * 100 + fast * 50 + 200;
  return { kind: 'swim', title: 'Threshold intervals', purpose: 'Raise the pace you can hold for race distances.', int: c.deload ? 'moderate' : 'hard', zone: 'Strong, sustainable · RPE 7', dist, min: swimMin(dist, n * 0.33 + 6),
    eq: 'Pool, pace clock',
    secs: [{ n: 'Warm-up', it: ['300 {u} easy', '4 × 50 {u} build (easy to moderate), 15 s rest'] },
      { n: 'Main set', it: [`${n} × 100 {u} at threshold, 20 s rest`, 'Hold the same time on every rep; first rep should feel controlled'] },
      ...(fast ? [{ n: 'Speed', it: ['4 × 50 {u} fast, 30 s rest'] }] : []),
      { n: 'Cool-down', it: ['200 {u} easy'] }],
    tips: ['Note your 100 time on rep 1 and the last rep; aim for under 3 s drift.', ...SWIM_TIPS.slice(0, 2)], alt: 'Feeling flat: swim the main set as 100s at steady effort (RPE 5).' };
};
B['swim-speed'] = c => {
  const n = c.deload ? 6 : step(c, [8, 10, 12]), dist = 300 + 200 + n * 25 + 400 + (c.deload ? 0 : 300) + 200;
  return { kind: 'swim', title: 'Speed intervals', purpose: 'Short fast repeats with full recovery to improve speed and stroke power.', int: c.deload ? 'moderate' : 'hard', zone: 'Very fast reps · RPE 8–9, easy between', dist, min: swimMin(dist, n * 0.6 + 6), eq: 'Pool, pace clock',
    secs: [{ n: 'Warm-up', it: ['300 {u} easy', '4 × 50 {u} build, 15 s rest'] },
      { n: 'Main set', it: [`${n} × 25 {u} fast, 40 s rest`, 'Fast but clean: no thrashing', '4 × 100 {u} easy aerobic, 15 s rest'] },
      ...(c.deload ? [] : [{ n: 'Second set', it: ['6 × 50 {u} fast, 30 s rest'] }]),
      { n: 'Cool-down', it: ['200 {u} easy'] }],
    tips: ['Quality over quantity: stop the set if your stroke falls apart.', 'Strong kick for the first few strokes off each wall.'], alt: 'Shoulders tired: swap fast reps for kick-board sprints.' };
};
B['swim-mixed'] = c => {
  const big = c.deload ? [100, 200, 100] : c.bw >= 3 ? [100, 200, 300, 300, 200, 100] : [100, 200, 300, 200, 100];
  const dist = 300 + 200 + big.reduce((a, b) => a + b, 0) + 200;
  return { kind: 'swim', title: 'Pyramid set', purpose: 'Mixed distances to train pacing across different lengths.', int: 'moderate', zone: 'Steady to moderately hard · RPE 5–7', dist, min: swimMin(dist, big.length * 0.4 + 5), eq: 'Pool',
    secs: [{ n: 'Warm-up', it: ['300 {u} easy', '4 × 50 {u}: drill of choice / swim'] },
      { n: 'Main set', it: [`Pyramid: ${big.join(' – ')} {u}, 20 s rest each`, 'Shorter swims a little faster than longer ones', 'Breathe every 3 strokes where comfortable'] },
      { n: 'Cool-down', it: ['200 {u} easy'] }],
    tips: SWIM_TIPS, alt: 'Use a pull buoy for the longest rep to rest the legs.' };
};
B['swim-pace'] = c => {
  const rounds = c.deload ? 2 : step(c, [2, 3, 3]), n150 = 4;
  const dist = 300 + rounds * 300 + n150 * 150 + 200;
  return { kind: 'swim', title: 'Pace control', purpose: 'Learn to judge and hold an even pace: the most useful race skill in the water.', int: 'moderate', zone: 'Descending effort, then steady · RPE 5–7', dist, min: swimMin(dist, 8), eq: 'Pool, pace clock',
    secs: [{ n: 'Warm-up', it: ['300 {u} easy'] },
      { n: 'Descend set', it: [`${rounds} rounds: 4 × 50 {u} descend 1–4 (15 s rest) + 100 {u} easy`, 'Rep 4 should be your fastest; rep 1 the easiest'] },
      { n: 'Main set', it: [`${n150} × 150 {u} holding the same time (±2 s), 20 s rest`] },
      { n: 'Cool-down', it: ['200 {u} easy'] }],
    tips: ['Count strokes per length; keep it the same as you tire.', 'Start conservatively; it is about consistency, not speed.'], alt: 'Swap 150s for 100s if the clock is hard to see.' };
};
B['swim-endurance'] = c => {
  const reps = c.deload ? 2 : clampI(step(c, [3, 3, 4]) + (c.block >= 3 ? 1 : 0), 2, 4), dist = 300 + reps * 400 + 200 + 200;
  return { kind: 'swim', title: 'Endurance swim', purpose: 'Long aerobic repeats to build swim-specific endurance.', int: 'moderate', zone: 'Steady aerobic · RPE 4–5', dist, min: swimMin(dist, reps * 0.5 + 4), eq: 'Pool; pull buoy optional',
    secs: [{ n: 'Warm-up', it: ['300 {u} easy, include 4 × 25 {u} drill'] },
      { n: 'Main set', it: [`${reps} × 400 {u} steady, 30 s rest`, 'Option: swim the last 400 with a pull buoy'] },
      { n: 'Easy', it: ['4 × 50 {u} relaxed backstroke or choice'] },
      { n: 'Cool-down', it: ['200 {u} easy'] }],
    tips: SWIM_TIPS, alt: 'Short on time: 2 × 400 steady.' };
};
B['swim-steady'] = c => {
  const cont = c.deload ? 800 : clampI(step(c, [1200, 1400, 1500]) + (c.block - 1) * 100, 800, 1500), dist = 300 + cont + 400 + 200;
  return { kind: 'swim', title: 'Long steady swim', purpose: 'Continuous swimming to build aerobic durability and a smooth, repeatable stroke.', int: 'moderate', zone: 'Steady aerobic · RPE 4–5', dist, min: swimMin(dist, 3), eq: 'Pool',
    secs: [{ n: 'Warm-up', it: ['300 {u} easy'] },
      { n: 'Main set', it: [`${cont} {u} continuous at a steady, even pace`, 'Breathe bilaterally where comfortable', '4 × 100 {u} slightly quicker, 15 s rest'] },
      { n: 'Cool-down', it: ['200 {u} easy'] }],
    tips: ['Practise sighting every 8–10 strokes for race habits.', ...SWIM_TIPS.slice(0, 2)], alt: 'Break the continuous swim into 200s with 10 s rest.' };
};
B['swim-longmix'] = c => {
  const n6 = c.deload ? 1 : 2, n15 = c.deload ? 2 : step(c, [4, 4, 6]), dist = 300 + n6 * 600 + n15 * 150 + 200;
  return { kind: 'swim', title: 'Long mixed swim', purpose: 'Long aerobic work with a few quicker repeats to finish strong.', int: 'moderate', zone: 'Steady, then moderately hard · RPE 4–6', dist, min: swimMin(dist, 5), eq: 'Pool; pull buoy',
    secs: [{ n: 'Warm-up', it: ['300 {u} easy'] },
      { n: 'Main set', it: [`${n6} × 600 {u} steady (second one with pull buoy), 40 s rest`, `${n15} × 150 {u} moderately hard, 20 s rest`] },
      { n: 'Cool-down', it: ['200 {u} easy'] }],
    tips: SWIM_TIPS, alt: 'Drop to 1 × 600 if shoulders feel fatigued.' };
};

// ----- bike -----
const bikeWarm = ['10 min easy spin, gradually raise resistance', 'Last 3 min: 3 × 20 s at higher cadence (100+ rpm)'];
const bike = (o, c) => ({ kind: 'bike', eq: 'Stationary bike, HR monitor, towel and water', tips: BIKE_TIPS, ...o });
B['bike-threshold'] = c => {
  const n = c.deload ? 3 : step(c, [4, 4, 5]), m = c.deload ? 3 : step(c, [4, 5, 4]);
  return bike({ title: 'Threshold intervals', purpose: 'Lift the effort you can sustain for long periods.', int: c.deload ? 'moderate' : 'hard', zone: 'Zone 4 {z4} on the work, Zone 2 between', min: 20 + n * m + (n - 1) * 3,
    secs: [{ n: 'Warm-up', it: bikeWarm }, { n: 'Main set', it: [`${n} × ${m} min Zone 4 {z4}`, '3 min easy Zone 2 spin between', 'Cadence 85–95 rpm; add resistance until HR reaches Zone 4 by minute 2'] }, { n: 'Cool-down', it: ['10 min easy spin'] }],
    alt: 'Low energy: ride 45 min Zone 2 instead.' }, c);
};
B['bike-z5'] = c => {
  const n = c.deload ? 5 : step(c, [8, 10, 10]);
  return bike({ title: 'Short hard intervals', purpose: 'Short Zone 5 efforts to raise top-end fitness.', int: c.deload ? 'moderate' : 'hard', zone: 'Zone 5 {z5} on the work, very easy between', min: 20 + n * 3,
    secs: [{ n: 'Warm-up', it: bikeWarm }, { n: 'Main set', it: [`${n} × 1 min hard: Zone 5 {z5}, RPE 9`, '2 min very easy spin between', 'Raise resistance 2–4 levels for each effort; cadence 95–105'] }, { n: 'Cool-down', it: ['10 min easy spin'] }],
    alt: 'Tired legs: 6 × 30 s instead of 1 min.' }, c);
};
B['bike-hill'] = c => {
  const n = c.deload ? 3 : step(c, [5, 5, 6]), m = 3;
  return bike({ title: 'Hill simulation', purpose: 'High-resistance, low-cadence efforts for muscular strength on the bike.', int: c.deload ? 'moderate' : 'hard', zone: 'Zone 4 {z4} at low cadence', min: 20 + n * m + (n - 1) * 3,
    secs: [{ n: 'Warm-up', it: bikeWarm }, { n: 'Main set', it: [`${n} × ${m} min high resistance at 60–70 rpm, Zone 4 {z4}`, '3 min easy spin at 90 rpm between', 'Seated, smooth pedal stroke; stand for the final 30 s if you like'] }, { n: 'Cool-down', it: ['10 min easy spin'] }],
    tips: ['Keep knees tracking straight; no grinding below 55 rpm.', ...BIKE_TIPS], alt: 'Knee discomfort: keep cadence above 75 rpm with less resistance.' }, c);
};
B['bike-tempo'] = c => {
  const m = c.deload ? 10 : step(c, [12, 15, 15]);
  return bike({ title: 'Tempo ride', purpose: 'Sustained Zone 3 to build muscular endurance.', int: c.deload ? 'easy' : 'moderate', zone: 'Zone 3 {z3}', min: 20 + 2 * m + 5,
    secs: [{ n: 'Warm-up', it: ['10 min easy spin'] }, { n: 'Main set', it: [`2 × ${m} min Zone 3 {z3}, cadence 85–90`, '5 min easy between'] }, { n: 'Cool-down', it: ['10 min easy spin'] }],
    alt: 'Short on time: one block instead of two.' }, c);
};
B['bike-z2'] = c => {
  const m = c.deload ? 35 : step(c, [40, 45, 45]);
  return bike({ title: 'Zone 2 endurance ride', purpose: 'Easy aerobic volume that builds fitness without fatigue.', int: 'easy', zone: 'Zone 2 {z2}', min: m,
    secs: [{ n: 'Warm-up', it: ['5 min easy'] }, { n: 'Main set', it: [`${m - 10} min steady Zone 2 {z2}`, 'Cadence 85–95, moderate resistance', 'Should be able to talk in full sentences'] }, { n: 'Cool-down', it: ['5 min easy'] }],
    alt: 'Elliptical or rower at the same effort.' }, c);
};
B['bike-cadence'] = c => {
  const n = c.deload ? 4 : step(c, [5, 6, 6]);
  return bike({ title: 'Cadence drills', purpose: 'Smoother, faster pedalling at easy effort.', int: 'easy', zone: 'Zone 2 {z2}, light resistance', min: 20 + n * 3 + 5,
    secs: [{ n: 'Warm-up', it: ['10 min easy'] }, { n: 'Main set', it: [`${n} × (1 min at 100–110 rpm / 2 min at 85 rpm)`, 'Light resistance; no bouncing in the saddle', '5 min single-leg focus: 30 s each leg on a light gear, other foot resting'] }, { n: 'Cool-down', it: ['10 min easy'] }],
    alt: 'Plain Zone 2 ride for the same time.' }, c);
};
B['bike-recovery'] = c => bike({ title: 'Recovery ride', purpose: 'Very easy spin to help the legs recover.', int: 'easy', zone: 'Zone 1 {z1}', min: 35,
  secs: [{ n: 'Ride', it: ['35 min very easy, Zone 1 {z1}', 'Light resistance, cadence 85–95', 'Finish feeling fresher than when you started'] }], alt: 'Skip it if you are tired; easy walking also works.' }, c);
B['bike-long'] = c => {
  const m = c.deload ? 50 : Math.min(65, 55 + 5 * (c.bw - 1) + 5 * Math.min(c.block - 1, 1));
  const tempo = !c.deload && c.block >= 2 && c.ri % 2 === 0;
  return bike({ title: 'Long aerobic ride', purpose: 'Your longest bike session: aerobic endurance and time in the saddle.', int: tempo ? 'moderate' : 'easy', zone: tempo ? 'Zone 2 {z2} with Zone 3 {z3} blocks' : 'Zone 2 {z2}', min: m,
    secs: [{ n: 'Warm-up', it: ['10 min easy'] },
      { n: 'Main set', it: tempo ? [`${m - 20} min Zone 2 {z2}`, 'In the second half: 2 × 10 min Zone 3 {z3}, 5 min easy between', 'Change hand position and cadence every 10 min'] : [`${m - 20} min steady Zone 2 {z2}`, 'Practise fuelling: drink every 15 min', 'Vary cadence 80–95 to stay fresh'] },
      { n: 'Cool-down', it: [c.brick ? '10 min easy, then straight to the brick run' : '10 min easy spin'] }],
    eq: `Stationary bike, bottles, fuel, towel${c.brick ? '; treadmill nearby for the brick' : ''}`, alt: 'Split into 2 rides on the same day if needed.' }, c);
};
B['alt-elliptical'] = c => ({ kind: 'bike', title: 'Elliptical or rower (Zone 2)', purpose: 'Low-impact aerobic substitute when the bike is unavailable.', int: 'easy', zone: 'Zone 2 {z2}', min: 40, eq: 'Elliptical or rowing machine',
  secs: [{ n: 'Session', it: ['5 min easy', '30 min Zone 2 {z2}', '5 min easy'] }], tips: ['Counts toward bike volume for the week.'], alt: 'Any low-impact cardio machine.' });

// ----- run -----
const run = o => ({ kind: 'run', eq: 'Treadmill (1% incline) or outdoor route', tips: RUN_TIPS, ...o });
const easyMin = c => c.deload ? 25 : Math.min(35, 25 + 5 * (c.bw - 1) + 5 * Math.min(c.block - 1, 1));
B['run-easy'] = c => {
  const m = easyMin(c), strides = !c.deload && c.gi % 2 === 1;
  return run({ title: 'Easy run', purpose: 'Aerobic base: relaxed, conversational running that builds durability.', int: 'easy', zone: 'Zone 2 {z2}', min: m,
    secs: [{ n: 'Warm-up', it: ['5 min very easy jog'] }, { n: 'Main set', it: [`${m - 10} min easy, Zone 2 {z2}`, ...(strides ? ['Finish with 6 × 20 s relaxed strides (quick, not sprinting), 40 s walk between'] : [])] }, { n: 'Cool-down', it: ['5 min easy jog or walk'] }],
    alt: 'Short on time: 25 min easy.' });
};
B['run-tempo'] = c => {
  const [n, m] = step(c, [[2, 8], [2, 10], [3, 7]]);
  return run({ title: 'Tempo run', purpose: 'Comfortably hard running to raise the pace you can sustain.', int: 'moderate', zone: 'Zone 3–4 {z3} on the blocks', min: 16 + n * m + (n - 1) * 2,
    secs: [{ n: 'Warm-up', it: ['8 min easy, last minute a little quicker'] }, { n: 'Main set', it: [`${n} × ${m} min at tempo: Zone 3 to low Zone 4, RPE 6–7`, '2 min easy jog between'] }, { n: 'Cool-down', it: ['8 min easy'] }],
    alt: 'Feeling flat: run it all at Zone 2.' });
};
B['run-fartlek'] = c => {
  const n = step(c, [6, 8, 10]);
  return run({ title: 'Fartlek', purpose: 'Unstructured speed: short quick surges to sharpen leg turnover.', int: 'moderate', zone: 'Surges in Zone 4 {z4}, easy between', min: 20 + n * 2,
    secs: [{ n: 'Warm-up', it: ['10 min easy'] }, { n: 'Main set', it: [`${n} × (1 min quick / 1 min easy)`, 'Quick = RPE 7, smooth and tall; not a sprint'] }, { n: 'Cool-down', it: ['10 min easy'] }],
    alt: 'Swap for 30 min easy with strides.' });
};
B['run-progression'] = c => {
  const m = step(c, [30, 35, 40]);
  return run({ title: 'Progression run', purpose: 'Start easy and finish strong: pacing control and fatigue resistance.', int: 'moderate', zone: 'Zone 2 {z2} building to Zone 4 {z4}', min: m,
    secs: [{ n: 'Run', it: [`First ${Math.round(m * 0.5)} min: Zone 2 {z2}`, `Next ${Math.round(m * 0.35)} min: Zone 3 {z3}`, `Last ${m - Math.round(m * 0.5) - Math.round(m * 0.35)} min: Zone 4 {z4}`, 'Treadmill: raise speed a little every 5 min'] }, { n: 'Cool-down', it: ['5 min walk'] }],
    alt: 'Stop the build at Zone 3 if legs are heavy.' });
};
B['run-cruise'] = c => {
  const n = step(c, [4, 5, 5]);
  return run({ title: 'Cruise intervals', purpose: 'Controlled threshold repeats with short recoveries. Strong, never all-out.', int: 'moderate', zone: 'Low Zone 4 {z4} on the reps', min: Math.round(16 + n * 3 + (n - 1) * 1.5),
    secs: [{ n: 'Warm-up', it: ['8 min easy', '3 × 20 s strides'] }, { n: 'Main set', it: [`${n} × 3 min at low Zone 4 {z4} (RPE 7), controlled: you could do one more`, '90 s easy jog between'] }, { n: 'Cool-down', it: ['8 min easy'] }],
    alt: 'Tired: 3 reps only, or make it a tempo run.' });
};
B['run-long'] = c => {
  const m = c.deload ? 40 : Math.min(90, 45 + 5 * (c.bw - 1) + 5 * (c.block - 1));
  return run({ title: 'Long run', purpose: 'Your longest run of the week: endurance, and legs that hold up.', int: 'moderate', zone: 'Zone 2 {z2}', min: m,
    secs: [{ n: 'Warm-up', it: ['5 min very easy jog'] }, { n: 'Main set', it: [`${m - 10} min steady, Zone 2 {z2}`, 'Slow enough to talk in full sentences', 'Over an hour: bring water, and something to eat'] }, { n: 'Cool-down', it: ['5 min walk'] }],
    alt: 'Short on time: 40 min easy.' });
};
B['run-intervals'] = c => {
  const n = step(c, [5, 6, 7]);
  return run({ title: 'Hard intervals', purpose: 'Repeats near your limit, to raise your top end.', int: 'hard', zone: 'Zone 5 {z5} on the reps, very easy between', min: 20 + n * 4 - 2,
    secs: [{ n: 'Warm-up', it: ['10 min easy', '3 × 20 s strides'] }, { n: 'Main set', it: [`${n} × 2 min hard, RPE 8–9`, '2 min easy jog or walk between', 'Run them evenly: the last as fast as the first'] }, { n: 'Cool-down', it: ['10 min easy'] }],
    alt: 'Tired: 1 min reps instead of 2.' });
};
B['run-hills'] = c => {
  const n = step(c, [6, 8, 10]);
  return run({ title: 'Hill repeats', purpose: 'Short climbs for strength and good form, with less pounding than flat sprints.', int: 'hard', zone: 'Zone 4–5 {z4} uphill, easy back down', min: 20 + Math.round(n * 2.25), eq: 'A steady hill, or a treadmill at 5–7% incline',
    secs: [{ n: 'Warm-up', it: ['10 min easy'] }, { n: 'Main set', it: [`${n} × 45 s uphill, strong but smooth`, 'Easy jog or walk back down, about 90 s', 'Lean from the ankles, short quick steps'] }, { n: 'Cool-down', it: ['10 min easy'] }],
    alt: 'No hill: 30 s fast, 90 s easy on the flat.' });
};
B['run-brick'] = c => {
  const m = c.deload ? 12 : step(c, [15, 18, 20]), fin = !c.deload && c.block >= 2;
  return run({ title: 'Brick run', purpose: 'Run straight off the bike to train the transition legs.', int: 'easy', zone: fin ? 'Zone 2 {z2}, last 5 min Zone 3 {z3}' : 'Zone 2 {z2}', min: m + 2, eq: 'Treadmill next to the bike, shoes ready',
    secs: [{ n: 'Transition', it: ['Change shoes within 2–3 min of finishing the ride'] }, { n: 'Run', it: [fin ? `${m - 5} min Zone 2 {z2}, then 5 min Zone 3 {z3}` : `${m} min easy, Zone 2 {z2}`, 'Short quick steps for the first few minutes until the legs come back'] }, { n: 'Cool-down', it: ['2 min walk'] }],
    alt: 'Short on time: 10 min easy.' });
};
B['run-bike-sub'] = c => ({ ...B['bike-z2']({ ...c, deload: true }), title: 'Bike instead of run', purpose: 'Keep the aerobic work while giving the legs a break from impact.', alt: 'Elliptical at Zone 2.' });

// ----- mobility -----
for (const [k, r] of Object.entries(MOB)) B['mob-' + k] = () => ({ kind: 'mobility', title: r.title, purpose: r.purpose, int: 'easy', zone: 'Relaxed', min: r.min, eq: 'Mat, foam roller',
  secs: [{ n: 'Routine', it: r.drills.map(d => `${d[0]}: ${d[1]}. ${d[2]}`) }], tips: ['Move slowly and breathe; never force a stretch into pain.'], alt: 'Short version: first three drills only.' });

// ----- strength -----
// About 45 s of work per set plus rest; in a superset the first move's rest is skipped.
function strMin(ex) {
  let t = 8;
  ex.forEach((e, i) => { const next = ex[i + 1]; t += e.sets * (0.75 + (e.ss && next?.ss === e.ss ? 0 : e.rest / 60)); });
  return Math.round(t / 5) * 5;
}
function strengthSession(tpl, c, D) {
  const t = STR[tpl], more = !c.deload && trend('strength', c.key, D) < 0 ? 30 : 0;
  const ex = t.slots.map((s, i) => {
    const sub = D.exSubs[`${c.block}:${s.k}`];
    const id = sub || s.pool[Math.floor((c.block - 1 + (i % 2)) / 2) % s.pool.length];
    return { k: s.k, id, sets: c.deload ? Math.max(1, s.sets - 1) : s.sets, lo: s.lo, hi: s.hi, rest: s.rest + more, rir: c.deload ? '3–4' : s.rir, ss: s.ss || '' };
  });
  const sets = ex.reduce((a, e) => a + e.sets, 0);
  return { kind: 'strength', tpl, title: t.title, purpose: t.purpose, int: tpl === 'C' || c.deload ? 'moderate' : 'hard',
    zone: c.deload ? 'Deload: same weights, fewer sets, 3–4 reps in reserve' : `Leave ${tpl === 'C' ? '3' : '1–2'} reps in reserve`, min: strMin(ex), ex, adj: more ? 'Longer rests: recent strength sessions were harder than planned.' : '', eq: 'Dumbbells, barbell, cables, machines (see each exercise)',
    secs: [{ n: 'Warm-up', it: ['5 min easy cardio', tpl === 'A' ? 'Band pull-aparts and arm circles, 2 × 15' : '10 bodyweight squats, 10 glute bridges, 10 leg swings each side', 'One or two light ramp-up sets of the first exercise'] }],
    tips: ['Log weight, reps and RIR for every set. Your next target is calculated from it.', 'Tick "form felt off" if needed and the weight will hold.'], alt: 'Short on time: do the first four exercises only.' };
}

// ---------- plans ----------
// Workouts that change from week to week, by what kind of session they are
const MIX = {
  'mix-swim': c => c.deload ? 'swim-tech' : pick(['swim-threshold', 'swim-speed', 'swim-mixed', 'swim-pace'], c.ri),
  'mix-swim-long': c => pick(['swim-endurance', 'swim-steady', 'swim-longmix'], c.ri),
  'mix-bike': c => pick(['bike-tempo', 'bike-threshold', 'bike-z5', 'bike-hill'], c.ri),
  'mix-bike-easy': c => c.deload ? 'bike-recovery' : pick(['bike-z2', 'bike-cadence', 'bike-z2'], c.ri),
  'mix-run': c => c.deload ? 'run-easy' : pick(['run-tempo', 'run-fartlek', 'run-progression', 'run-cruise'], c.ri),
  'mix-run-fast': c => c.deload ? 'run-easy' : pick(['run-tempo', 'run-intervals', 'run-cruise', 'run-hills', 'run-progression', 'run-fartlek'], c.ri),
  'mix-mob': c => c.gi % 2 ? 'mob-itb' : 'mob-hips',
  'mix-mob-rec': c => c.gi % 2 ? 'mob-recovery' : 'mob-itb',
};
const MIX_NAME = { 'mix-swim': 'Swim intervals', 'mix-swim-long': 'Long swim', 'mix-bike': 'Hard ride', 'mix-bike-easy': 'Easy ride', 'mix-run': 'Faster run', 'mix-run-fast': 'Speed and hills', 'mix-mob': 'Hips and maintenance', 'mix-mob-rec': 'Recovery and maintenance' };
// A run picked by name has no easier-week version of its own: an easy run takes its place
const FASTER_RUNS = ['run-tempo', 'run-fartlek', 'run-progression', 'run-cruise', 'run-intervals', 'run-hills'];
const resolve = (cat, c) => MIX[cat] ? MIX[cat](c) : c.deload && FASTER_RUNS.includes(cat) ? 'run-easy' : cat;

/* The plans to choose from. days: Monday to Sunday, each a list of workouts; "?" marks an optional one, and "name=" sets
   the slot, which is part of the ids of the triathlon plan's sessions, so those never change. "own" is the one you build. */
const PLANS = {
  tri: { name: 'Triathlon', about: 'Swimming, cycling and running, with strength and mobility to back them up.', days: [
    ['str-a=strA', 'swim-tech=swim-tech'], ['bike-hard=mix-bike', 'run-1=run-easy'], ['str-b=strB', 'mob-1=mix-mob'], ['swim-int=mix-swim', 'run-3=mix-run'],
    ['str-c=strC?', 'bike-easy=mix-bike-easy'], ['bike-long=bike-long', 'run-brick=run-brick'], ['swim-long=mix-swim-long', 'mob-3=mix-mob-rec']] },
  run: { name: 'Running', about: 'Four runs a week: two easy, one faster and a long one that grows. Strength is optional.', days: [
    ['run-easy'], ['strC?'], ['mix-run-fast'], ['mix-mob'], ['run-easy'], [], ['run-long']] },
  swim: { name: 'Swimming', about: 'Four swims a week: technique, intervals, a steady one and a long one. Strength is optional.', days: [
    ['swim-tech'], ['strA?'], ['mix-swim'], ['mob-thoracic'], ['swim-steady'], [], ['mix-swim-long']] },
  bike: { name: 'Cycling', about: 'A hard ride, an easy one, a long one and a recovery spin. Strength is optional.', days: [
    ['strC?'], ['mix-bike'], ['mob-post'], ['mix-bike-easy'], [], ['bike-long'], ['bike-recovery?']] },
  lift: { name: 'Lifting', about: 'Upper and lower body, twice each. The weights go up as you log your sets.', days: [
    ['strA'], ['strB'], ['mob-hips?'], ['strA'], ['strB'], ['bike-z2?'], []] },
  runlift: { name: 'Running and lifting', about: 'Three runs and two strength days, placed so your legs get to recover.', days: [
    ['strA'], ['mix-run'], ['strB'], ['run-easy'], ['mix-mob?'], ['run-long'], []] },
  fit: { name: 'General fitness', about: 'Two full-body strength days and two easy cardio days. A good place to start.', days: [
    ['strD'], ['run-easy'], [], ['strD'], ['mix-mob?'], ['bike-z2'], []] },
  own: { name: 'Your own', about: 'Build your week yourself: any workout, on any day.' },
};
const planOf = D => PLANS[D.settings.plan] ? D.settings.plan : 'tri';
const tally = t => { let h = 5381; for (let i = 0; i < t.length; i++) h = (h * 33 ^ t.charCodeAt(i)) >>> 0; return h.toString(36); };
// Which plan a session was made by: untouched ones of another plan give way to the current one (refreshPlanned)
const planKey = D => planOf(D) === 'own' ? `own-${tally(JSON.stringify(D.settings.own || []))}` : planOf(D);
/* A plan's week, Monday to Sunday. Each workout: { slot, c: what it is, o: optional }, or in place of c
   own: { k: sport, n: name, m: minutes, d: a swim's distance, x: what to do }. */
function planDays(id, D) {
  if (id === 'own') return Array.from({ length: 7 }, (_, mi) => (D.settings.own?.[mi] || []).map((e, i) => ({ ...e, slot: `own-${mi}-${i}` })));
  return PLANS[id].days.map((day, mi) => day.map((t, i) => {
    const [, slot, c, o] = t.match(/^(?:(.+)=)?([^?]+)(\??)$/);
    return { slot: slot || `${id}-${mi}-${i}`, c, ...(o ? { o: 1 } : {}) };
  })).map(day => day.filter(e => !(e.slot === 'run-3' && +D.settings.runsPerWeek === 2)));
}
// A plan as the start of your own
const ownFrom = (id, D) => planDays(id, D).map(day => day.map(({ slot, ...e }) => e));
// A long ride leads into the brick run only where one follows it
const leadsToBrick = D => planDays(planOf(D), D).some(day => day.some(e => e.c === 'run-brick'));

// A workout you wrote yourself. Nothing about it adapts.
function ownBody(o) {
  const min = +o.m || 30;
  return { kind: o.k, title: o.n, purpose: 'A workout of your own.', int: o.i || 'moderate', zone: 'As you planned it', min, est: min, eq: 'Whatever you need', adj: '', cat: 'own',
    secs: [{ n: 'Workout', it: [o.x || o.n] }], tips: ['Log how it went, so your progress counts it.'], alt: 'Anything similar.',
    ...(o.k === 'swim' ? { dist: +o.d || 0 } : {}), ...(o.k === 'strength' ? { tpl: '', ex: [] } : {}) };
}
// The session for one workout of a plan, in the week c stands for
function bodyOf(e, c, D) {
  if (e.own) return ownBody(e.own);
  const cat0 = resolve(e.c, c), kind = kindOf(cat0), a = adapt(kind, c, D), cat = resolve(e.c, a), body = build(cat, c, D);
  if (cat !== cat0) body.adj = adjText(kind, a.lvl);
  return body;
}

// est is the generic time estimate; min is that estimate scaled to how long you actually take.
function build(cat, c, D) {
  let b;
  if (cat.startsWith('str')) b = strengthSession(cat.slice(3), c, D);
  else {
    const kind = kindOf(cat), a = adapt(kind, c, D), raw = B[cat](c);
    b = a === c ? raw : B[cat](a);
    b.adj = JSON.stringify([b.min, b.secs]) === JSON.stringify([raw.min, raw.secs]) ? '' : adjText(kind, a.lvl);
  }
  const est = b.min, by = b.kind === 'strength' ? 5 : 1;
  const min = b.kind === 'bike' || b.kind === 'run' ? est : Math.max(by, Math.round(est * timeFactor(b, c.key, D) / by) * by);
  return { ...b, est, min, cat };
}
const ctxOf = (w, D) => ({ ...w.ph, key: w.key, brick: leadsToBrick(D) });

function generateWeek(key, D) {
  const ph = phaseFor(key, D);
  if (!ph) return null;
  const pl = planKey(D), w = { key, ph, sessions: [], v: 2, pl };
  const c = ctxOf(w, D);
  // Plans run Monday to Sunday, and each workout keeps its weekday whichever day the week starts on.
  // Nothing is planned before the day the plan starts.
  planDays(planOf(D), D).forEach((day, mi) => day.forEach((e, ord) => {
    const di = (mi + 8 - WS) % 7;
    if (ymd(addDays(parseYmd(key), di)) < D.settings.start) return;
    w.sessions.push({ id: `${key}-${e.slot}`, slot: e.slot, day: di, ord, ...bodyOf(e, c, D), optional: !!e.o, status: 'planned', log: null, pl });
  }));
  return w;
}

// Puts a workout of your choice on a day. Its slot is unique, so it can be told apart on every device.
function addWorkout(w, day, e, D) {
  const slot = `x${Date.now().toString(36)}`, ord = Math.max(-1, ...w.sessions.filter(s => s.day === day).map(s => s.ord)) + 1;
  const s = { id: `${w.key}-${slot}`, slot, day, ord, ...bodyOf(e, ctxOf(w, D), D), optional: false, status: 'planned', log: null, custom: true, added: true };
  w.sessions.push(s);
  return s;
}

/* Groups the weeks by the week start in d.settings, and makes it the one in use. Weeks kept under another start
   (before it changed, or from a device that has not caught up yet) are regrouped by each workout's date: every
   workout keeps its day, its log and its history, and takes the id its new week gives its slot. When two copies
   of one workout meet, they are merged part by part (mergeSession in store.js). */
function realign(d) {
  WS = d.settings.weekStart === 0 ? 0 : 1;
  const off = k => weekKeyOf(parseYmd(k)) !== k;
  for (const k of Object.keys(d.overrides || {})) if (off(k)) { const nk = weekKeyOf(parseYmd(k)); if (!(nk in d.overrides)) d.overrides[nk] = d.overrides[k]; delete d.overrides[k]; }
  const stale = Object.keys(d.weeks || {}).filter(off);
  if (!stale.length) return d;
  const t = d.t || (d.t = {}), done = s => s.status === 'done' || s.status === 'modified';
  const rank = s => [t[s.id] || 0, (done(s) ? 2 : 0) + (s.log ? 1 : 0)];
  const better = (a, b) => { const [ta, wa] = rank(a), [tb, wb] = rank(b); return ta !== tb ? ta > tb : wa > wb; };
  for (const k of stale) {
    const w = d.weeks[k]; delete d.weeks[k];
    for (const s of w.sessions) {
      const date = addDays(parseYmd(k), s.day), nk = weekKeyOf(date);
      const into = d.weeks[nk] || (d.weeks[nk] = { key: nk, ph: null, sessions: [], v: w.v || 2 });
      if (w.act) into.act = true;
      const id = `${nk}-${s.slot}`, moved = { ...s, id, day: dayIdx(date) };
      if (t[s.id]) { t[id] = Math.max(t[id] || 0, t[s.id]); if (s.id !== id) delete t[s.id]; }
      const i = into.sessions.findIndex(x => x.id === id);
      if (i < 0) into.sessions.push(moved);
      else {
        const [win, lose] = better(moved, into.sessions[i]) ? [moved, into.sessions[i]] : [into.sessions[i], moved];
        const m = mergeSession(win, lose);
        into.sessions[i] = m.session;
        if (m.changed) t[id] = (t[id] || 0) + 1;
      }
    }
  }
  for (const w of Object.values(d.weeks)) w.ph = phaseFor(w.key, d);
  return d;
}

// Rebuild planned, unedited sessions (after a phase or settings change). Done/skipped/edited ones stay.
function refreshPlanned(w, D) {
  w.ph = phaseFor(w.key, D);
  const fresh = generateWeek(w.key, D);
  // A day that has arrived is locked: its workouts never change after the fact, even when
  // a log elsewhere teaches the planner something. Only days still ahead are planned again.
  // After choosing another plan, today is still open: only what you have done, changed or logged stays.
  const today = todayKey(), pl = planKey(D), dateOf = day => ymd(addDays(parseYmd(w.key), day));
  const other = s => (s.pl || 'tri') !== pl, touched = s => s.status !== 'planned' || s.custom || s.log;
  const switched = other(w) || w.sessions.some(s => !touched(s) && other(s) && dateOf(s.day) >= today);
  const arrived = day => switched ? dateOf(day) < today : dateOf(day) <= today;
  const keep = w.sessions.filter(s => touched(s) || (s.started && !other(s)) || arrived(s.day));
  const byId = Object.fromEntries(w.sessions.map(s => [s.id, s]));
  const out = keep.slice();
  for (const f of fresh.sessions) {
    if (out.some(s => s.id === f.id)) continue;
    const same = byId[f.id], old = same && !other(same) ? same : null;
    if (arrived(old && old.moved ? old.day : f.day)) continue;
    if (old?.started) Object.assign(f, { started: old.started, first: old.first, clock: old.clock });
    out.push(old && old.moved ? { ...f, day: old.day, ord: old.ord, moved: true } : f);
  }
  w.sessions = out;
  w.pl = pl;
}

// ---------- learning from logs ----------
const kindOf = cat => ({ str: 'strength', mob: 'mobility', alt: 'bike' })[cat.slice(0, 3)] || cat.split('-')[0];
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
// Finished sessions with a log, oldest first
function logged(D, f, upTo) {
  const out = [];
  for (const w of Object.values(D.weeks)) for (const s of w.sessions) {
    if ((s.status !== 'done' && s.status !== 'modified') || !s.log || !f(s)) continue;
    const date = ymd(addDays(parseYmd(w.key), s.day));
    if (date <= upTo) out.push({ s, date, deload: !!w.ph?.deload });
  }
  return out.sort((a, b) => a.date < b.date ? -1 : 1);
}
const weekEnd = key => ymd(addDays(parseYmd(key), 6));
const okHR = h => +h >= 40 && +h <= 230;

// How hard a session was compared with what it should have been: above 0 harder, below 0 easier, null = nothing to go on.
function strain(s, D, date) {
  const l = s.log; if (!l) return null;
  let v = 0, n = 0;
  if (+l.rpe) { const d = +l.rpe - { easy: 3, moderate: 6, hard: 8 }[s.int]; n++; v += d >= 3 ? 2 : d >= 2 ? 1 : d <= -2 ? -1 : 0; }
  if (+l.feel) { n++; v += { 1: 1, 2: 0.5, 5: -0.5 }[l.feel] || 0; }
  if (okHR(l.hr)) {
    n++;
    const max = +D.settings.maxHR, rest = +D.settings.restHR || 0;
    // easy cardio should stay under the top of Zone 2; everything is also compared with your own recent average
    const over = max && s.int === 'easy' && s.kind !== 'strength' && +l.hr > rest + (max - rest) * 0.7 + 5;
    const prev = logged(D, x => x !== s && x.kind === s.kind && x.int === s.int && x.tpl === s.tpl && okHR(x.log.hr), date).slice(-6).map(x => +x.s.log.hr);
    const diff = prev.length >= 2 ? +l.hr - mean(prev) : 0;
    v += over || diff >= 8 ? 1 : diff <= -8 ? -0.5 : 0;
  }
  if ((s.kind === 'bike' || s.kind === 'run') && +l.min && +l.min < s.min * 0.75) { n++; v += 1; }
  return n ? v : null;
}
// -1 ease off, 0 as planned, +1 step up. Uses the last three sessions of a sport from the past four weeks.
function trend(kind, key, D) {
  const end = [todayKey(), weekEnd(key)].sort()[0], from = ymd(addDays(parseYmd(end), -28));
  const v = logged(D, s => s.kind === kind, end).filter(x => x.date >= from && !x.deload).map(x => strain(x.s, D, x.date)).filter(x => x != null).slice(-3);
  if (v.length < 2) return 0;
  const a = mean(v);
  return a >= 1 ? -1 : a <= -0.75 ? 1 : 0;
}
// Shift a sport one step along its weekly progression; easing below the first step uses the deload version.
function adapt(kind, c, D) {
  const lvl = c.deload || kind === 'strength' || kind === 'mobility' ? 0 : trend(kind, c.key, D);
  return lvl ? { ...c, lvl, bw: Math.max(1, c.bw + lvl), deload: c.bw + lvl < 1 } : c;
}
const adjText = (kind, lvl) => lvl < 0 ? `Eased: recent ${kind} sessions were harder than planned.` : `Stepped up: recent ${kind} sessions were easier than planned.`;
// Your actual time divided by the estimate, averaged over the last four similar sessions
function timeFactor(b, key, D) {
  const all = logged(D, s => s.kind === b.kind && +s.log.min > 0, weekEnd(key)), same = all.filter(x => x.s.tpl === b.tpl);
  const r = (same.length ? same : all).slice(-4).map(({ s }) => {
    let est = s.est || s.min;
    if (s.kind === 'swim' && +s.log.dist && s.dist) est *= +s.log.dist / s.dist;
    if (s.kind === 'strength') {
      const n = Object.values(s.log.ex || {}).reduce((a, e) => a + (e.sets || []).filter(x => +x?.r > 0).length, 0), all = s.ex.reduce((a, e) => a + e.sets, 0);
      if (n && n < all) est = 8 + (est - 8) * n / all;
    }
    return Math.max(0.6, Math.min(1.6, +s.log.min / est));
  });
  return r.length ? mean(r) : 1;
}

// ---------- strength history & targets ----------
const lbToUnit = (lb, kg) => kg ? (lb >= 10 ? lb / 2 : lb === 5 ? 2.5 : 1) : lb;
function history(exId, D, beforeKey) {
  const out = [];
  for (const w of Object.values(D.weeks)) for (const s of w.sessions) {
    if (s.kind !== 'strength' || !s.log?.ex) continue;
    const date = ymd(addDays(parseYmd(w.key), s.day));
    if (beforeKey && date >= beforeKey) continue;
    for (const [k, e] of Object.entries(s.log.ex)) {
      if (e.id !== exId) continue;
      const sets = (e.sets || []).filter(x => x && +x.r > 0);
      if (sets.length) out.push({ date, sets, poor: !!e.poor, deload: !!w.ph?.deload, tr: e.tr, sid: s.id, ses: s });
    }
  }
  return out.sort((a, b) => a.date < b.date ? -1 : 1);
}
function target(e, D, dateKey, deload) {
  const kg = D.settings.wunit === 'kg', inc = lbToUnit(EX[e.id].inc, kg);
  const h = history(e.id, D, dateKey).filter(x => !x.deload);
  const last = h[h.length - 1];
  if (!last) return { w: null, r: e.lo, note: '' };
  const w = Math.max(...last.sets.map(s => +s.w || 0));
  const work = last.sets.filter(s => (+s.w || 0) === w);
  const minR = Math.min(...work.map(s => +s.r));
  const tr = last.tr || e.lo;
  const gapWeeks = (parseYmd(dateKey) - parseYmd(last.date)) / 6048e5;
  const goal = e.rir.split('–').map(Number), rirs = work.filter(s => s.rir != null && s.rir !== '').map(s => parseInt(s.rir, 10));
  const empty = rirs.length && Math.min(...rirs) === 0 && goal[0] >= 1;             // hit failure when reps should have been left
  const spare = rirs.length && mean(rirs) >= Math.min(4, goal[goal.length - 1] + 2); // far too easy
  const u = kg ? 'kg' : 'lb';
  let t;
  if (gapWeeks > 6) t = { w, r: clampI(minR - 2, e.lo, e.hi), note: `Returning exercise: based on ${fmtShort(last.date)} (${w || 'BW'} × ${minR}).` };
  else if (last.poor) t = { w, r: tr, note: 'Held: form or recovery was flagged last time.' };
  else if (minR >= tr && strain(last.ses, D, last.date) >= 1) t = { w, r: tr, note: 'Held: last session was harder than planned.' };
  else if (minR >= tr && empty) t = { w, r: tr, note: 'Held: no reps left in reserve last time.' };
  else if (minR >= e.hi && work.length >= Math.min(e.sets, last.sets.length)) t = inc ? { w: w + inc, r: e.lo, note: `Hit ${e.hi} reps on every set: +${inc} ${kg ? 'kg' : 'lb'}, back to ${e.lo} reps.` } : { w, r: e.hi, note: 'Top of the range: add load or slow the tempo.' };
  else if (minR >= tr && spare && inc) t = { w: w + inc, r: tr, note: `Plenty in reserve last time: +${inc} ${u}.` };
  else if (minR >= tr) t = { w, r: Math.min(tr + 2, e.hi), note: `Hit ${tr} last time: aim for ${Math.min(tr + 2, e.hi)} reps.` };
  else if (minR < e.lo && inc && (w > inc || w < 0) && !(rirs.length && Math.min(...rirs) > goal[0])) t = { w: w - inc, r: e.lo, note: `Only ${minR} reps last time: -${inc} ${u}.` };
  else t = { w, r: tr, note: `Repeat: last time ${minR} reps on the hardest set.` };
  if (deload) t = { w: t.w, r: e.lo, note: 'Deload: same weight, fewer sets, stop well short of failure.' };
  t.last = last;
  return t;
}
function fmtShort(s) { const d = parseYmd(s); return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); }

// ---------- schedule analysis ----------
const isHard = s => s.int === 'hard' || s.cat === 'bike-long';
function warnings(w) {
  const out = [], by = Array.from({ length: 7 }, (_, i) => w.sessions.filter(s => s.day === i && s.status !== 'skipped'));
  const has = (d, f) => d >= 0 && d < 7 && by[d].some(f);
  const tpl = t => s => s.kind === 'strength' && s.tpl === t;
  for (let d = 0; d < 6; d++) {
    const a = dayName(d).slice(0, 3), b = dayName(d + 1).slice(0, 3);
    if (has(d, tpl('A')) && has(d + 1, tpl('A'))) out.push(`Upper-body strength on ${a} and ${b}: the same muscles need 48 h.`);
    if (has(d, tpl('B')) && has(d + 1, tpl('B'))) out.push(`Lower-body strength on ${a} and ${b}: the same muscles need 48 h.`);
    if ((has(d, tpl('B')) && has(d + 1, tpl('C'))) || (has(d, tpl('C')) && has(d + 1, tpl('B')))) out.push(`Lower and athletic strength on ${a} and ${b}: both load the legs.`);
    if (has(d, tpl('D')) && has(d + 1, tpl('D'))) out.push(`Full-body strength on ${a} and ${b}: the same muscles need 48 h.`);
    if (has(d, tpl('B')) && has(d + 1, s => s.kind !== 'strength' && isHard(s) && (s.kind === 'bike' || s.kind === 'run'))) out.push(`Lower-body strength on ${a} leaves tired legs for ${b}'s hard ${by[d + 1].find(s => isHard(s)).kind} session.`);
    if (has(d, s => s.kind === 'run') && has(d + 1, s => s.kind === 'run')) out.push(`Runs on ${a} and ${b}: back-to-back running days stack up impact.`);
    const legHard = x => (x.kind === 'strength' && x.tpl === 'B') || ((x.kind === 'bike' || x.kind === 'run') && isHard(x));
    if (d < 5 && [0, 1, 2].every(i => has(d + i, legHard))) out.push(`${a}–${dayName(d + 2).slice(0, 3)}: three leg-demanding days in a row. Consider an easy day in between.`);
  }
  by.forEach((list, d) => {
    if (list.filter(isHard).length >= 2) out.push(`${dayName(d)} has two demanding sessions.`);
    if (list.length >= 4) out.push(`${dayName(d)} has ${list.length} sessions; that is a long day.`);
    const brick = list.find(s => s.cat === 'run-brick');
    if (brick && !list.some(s => s.kind === 'bike' && s.ord < brick.ord)) out.push(`The brick run on ${dayName(d)} is no longer after a bike ride: treat it as a normal easy run.`);
  });
  return [...new Set(out)];
}

// ---------- volume ----------
function volume(w) {
  const v = { swim: [0, 0], bike: [0, 0], run: [0, 0], strength: [0, 0], sessions: [0, 0] };
  for (const s of w.sessions) {
    if (s.optional && s.status !== 'done' && s.status !== 'modified' && s.kind === 'mobility') continue;
    const done = s.status === 'done' || s.status === 'modified';
    const amt = s.kind === 'swim' ? (done && s.log?.dist ? +s.log.dist : s.dist) : s.kind === 'strength' ? s.ex.reduce((a, e) => a + e.sets, 0) : (done && s.log?.min ? +s.log.min : s.min);
    const planned = s.kind === 'swim' ? s.dist : s.kind === 'strength' ? s.ex.reduce((a, e) => a + e.sets, 0) : s.min;
    if (v[s.kind]) { v[s.kind][1] += planned; if (done) v[s.kind][0] += amt; }
    if (s.kind !== 'mobility' || !s.optional) { v.sessions[1]++; if (done) v.sessions[0]++; }
  }
  return v;
}

// Easier version for low-readiness days.
function easier(s, c, D) {
  if (s.kind === 'strength') return { ...s, ex: s.ex.map(e => ({ ...e, sets: Math.max(1, e.sets - 1), rir: '3–4' })), int: 'moderate', zone: 'Easier day: one less set each, 3–4 reps in reserve', mod: 'easier' };
  if (s.kind === 'swim') return { ...build('swim-tech', { ...c, deload: true }, D), title: 'Easy swim (eased)', mod: 'easier' };
  if (s.kind === 'bike') return { ...B['bike-z2']({ ...c, deload: true }), cat: 'bike-z2', adj: '', min: Math.max(30, Math.round(s.min * 0.7)), title: 'Easy ride (eased)', mod: 'easier' };
  if (s.kind === 'run') { const k = s.cat === 'run-brick' ? 'run-brick' : 'run-easy'; return { ...B[k]({ ...c, deload: true }), cat: k, adj: '', title: (k === 'run-brick' ? 'Brick run' : 'Easy run') + ' (eased)', mod: 'easier' }; }
  return s;
}
const SUBS = {
  swim: ['swim-tech', 'swim-threshold', 'swim-speed', 'swim-mixed', 'swim-pace', 'swim-endurance', 'swim-steady', 'swim-longmix', 'bike-z2'],
  bike: ['bike-z2', 'bike-tempo', 'bike-threshold', 'bike-z5', 'bike-hill', 'bike-cadence', 'bike-recovery', 'bike-long', 'alt-elliptical'],
  run: ['run-easy', 'run-long', 'run-tempo', 'run-fartlek', 'run-progression', 'run-cruise', 'run-intervals', 'run-hills', 'run-brick', 'run-bike-sub', 'alt-elliptical'],
  mobility: Object.keys(MOB).map(k => 'mob-' + k),
  strength: ['strA', 'strB', 'strC', 'strD'],
};
// Everything there is to put in a week, by sport: the ones that change weekly first
const CHOICES = Object.fromEntries(['swim', 'bike', 'run', 'strength', 'mobility'].map(k => [k,
  [...Object.keys(MIX).filter(m => m.startsWith(k === 'mobility' ? 'mix-mob' : `mix-${k}`)), ...SUBS[k].filter(c => kindOf(c) === k && c !== 'run-bike-sub')]]));
const catTitle = (cat, D) => MIX_NAME[cat] || build(cat, { ri: 0, gi: 0, block: 1, bw: 1, deload: false, every: 4, key: weekKeyOf(new Date()) }, D).title;
