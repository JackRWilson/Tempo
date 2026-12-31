/* Exercise library, strength templates, mobility routines and drill lists.
   Everything here is static data; engine.js decides what goes into each week. */

// inc: weight step in lb (kg uses half, see engine). type: reps | time (seconds) | carry (metres/yards walked)
const EX = {
  // ---- Upper: horizontal press
  'incline-db': { n: 'Incline dumbbell press', m: 'Upper chest, front delts, triceps', eq: 'Dumbbells, adjustable bench (30–45°)', inc: 5,
    cues: ['Shoulder blades pinned back and down', 'Lower to upper chest with elbows ~45° from torso', 'Press up and slightly in; do not clank the bells', 'Feet planted, slight arch, glutes on bench'] },
  'flat-db': { n: 'Flat dumbbell press', m: 'Chest, front delts, triceps', eq: 'Dumbbells, flat bench', inc: 5,
    cues: ['Kick the bells up from your knees to start', 'Elbows ~45°, forearms vertical', 'Lower until a stretch in the chest, 2–3 s down', 'Press without losing shoulder-blade position'] },
  'machine-chest': { n: 'Machine chest press', m: 'Chest, front delts, triceps', eq: 'Chest press machine', inc: 10,
    cues: ['Seat so handles line up with mid-chest', 'Shoulders back against the pad', 'Controlled 2 s lowering, full stretch', 'Do not let the stack touch between reps'] },
  'pushup': { n: 'Push-up', m: 'Chest, triceps, core', eq: 'Floor', inc: 0,
    cues: ['Body in one straight line, glutes tight', 'Hands just outside shoulders', 'Chest to a fist height off the floor', 'Elevate hands on a bench to make easier'] },

  // ---- Upper: vertical pull
  'lat-pulldown': { n: 'Lat pulldown', m: 'Lats, mid back, biceps', eq: 'Lat pulldown station', inc: 10,
    cues: ['Thighs locked under the pad', 'Lead with elbows down to your sides', 'Bar to upper chest, slight lean back', 'Full stretch at the top each rep'] },
  'pullup': { n: 'Pull-up (assisted if needed)', m: 'Lats, mid back, biceps', eq: 'Pull-up bar or assisted machine', inc: 5,
    cues: ['Start from a dead hang, shoulders engaged', 'Drive elbows to ribs, chest to bar', 'Control the descent', 'Log added weight, or assistance as a negative number'] },
  'neutral-pulldown': { n: 'Neutral-grip pulldown', m: 'Lats, teres, biceps', eq: 'Cable station, V-handle or neutral bar', inc: 10,
    cues: ['Palms facing each other', 'Pull handle to upper chest', 'Squeeze lats 1 s at the bottom', 'Arms fully straight at the top'] },

  // ---- Upper: vertical press
  'seated-db-ohp': { n: 'Seated dumbbell shoulder press', m: 'Delts, triceps, upper chest', eq: 'Dumbbells, upright bench', inc: 5,
    cues: ['Back against the pad, ribs down', 'Start with bells at ear height', 'Press up to just short of touching', 'Do not arch to finish the rep'] },
  'machine-ohp': { n: 'Machine shoulder press', m: 'Delts, triceps', eq: 'Shoulder press machine', inc: 10,
    cues: ['Handles at shoulder height at the start', 'Press straight up, head neutral', 'Lower with control to the start', 'Keep low back on the pad'] },
  'landmine-press': { n: 'Half-kneeling landmine press', m: 'Delts, upper chest, core', eq: 'Barbell in landmine or corner', inc: 5,
    cues: ['Kneel on the same side as the pressing arm', 'Squeeze the down-side glute', 'Press up and forward, reach at the top', 'Shoulder-friendly option for cranky joints'] },

  // ---- Upper: rows
  'cs-db-row': { n: 'Chest-supported dumbbell row', m: 'Mid back, rear delts, lats', eq: 'Dumbbells, incline bench', inc: 5,
    cues: ['Chest on the pad, chin tucked', 'Row elbows toward hips', 'Squeeze shoulder blades 1 s', 'Full reach at the bottom'] },
  'cable-row': { n: 'Seated cable row', m: 'Mid back, lats, biceps', eq: 'Seated row cable', inc: 10,
    cues: ['Sit tall, slight knee bend', 'Pull handle to lower ribs', 'Do not rock the torso', 'Let the shoulders reach forward at the end'] },
  'one-arm-row': { n: 'One-arm dumbbell row', m: 'Lats, mid back', eq: 'Dumbbell, flat bench', inc: 5,
    cues: ['Hand and knee on bench, flat back', 'Pull the bell to your hip pocket', 'No torso twisting', 'Reps are per arm'] },
  'sa-cable-row': { n: 'Single-arm cable row', m: 'Lats, mid back, anti-rotation core', eq: 'Cable station, D-handle', inc: 5,
    cues: ['Split stance or seated, square hips', 'Row to the hip without twisting', 'Reach long at the front', 'Reps are per arm'] },

  // ---- Arms
  'db-curl': { n: 'Dumbbell curl', m: 'Biceps, forearms', eq: 'Dumbbells', inc: 5, cues: ['Elbows pinned at your sides', 'Turn the pinky up at the top', '2 s lowering', 'No hip swing'] },
  'cable-curl': { n: 'Cable curl', m: 'Biceps', eq: 'Cable, straight or EZ bar', inc: 5, cues: ['Step back to keep tension at the bottom', 'Elbows fixed', 'Squeeze at the top', 'Slow lowering'] },
  'incline-curl': { n: 'Incline dumbbell curl', m: 'Biceps (long head)', eq: 'Dumbbells, incline bench', inc: 5, cues: ['Arms hang straight down behind torso', 'Curl without moving the upper arm', 'Full stretch every rep', 'Use lighter weight than standing'] },
  'pushdown': { n: 'Cable triceps pushdown', m: 'Triceps', eq: 'Cable, rope or bar', inc: 5, cues: ['Elbows tucked at your sides', 'Push down until arms are straight', 'Spread the rope at the bottom', 'Control back to 90°'] },
  'oh-cable-ext': { n: 'Overhead cable triceps extension', m: 'Triceps (long head)', eq: 'Cable, rope', inc: 5, cues: ['Face away from the stack, staggered stance', 'Elbows point forward, stay still', 'Extend fully overhead', 'Deep stretch behind the head'] },
  'skullcrusher': { n: 'EZ-bar skull crusher', m: 'Triceps', eq: 'EZ bar, flat bench', inc: 5, cues: ['Arms angled slightly back', 'Lower bar toward the top of the head', 'Only the elbows move', 'Stop if elbows complain'] },

  // ---- Shoulder stability
  'face-pull': { n: 'Face pull', m: 'Rear delts, rotator cuff, mid traps', eq: 'Cable, rope at face height', inc: 5, cues: ['Pull rope toward your forehead', 'Hands finish beside ears, thumbs back', 'Pause 1 s', 'Light and strict'] },
  'cable-er': { n: 'Cable external rotation', m: 'Rotator cuff (infraspinatus, teres minor)', eq: 'Cable at elbow height', inc: 2.5, cues: ['Towel between elbow and ribs', 'Rotate forearm out, elbow fixed', 'Slow return', 'Reps per arm; very light'] },
  'prone-y': { n: 'Incline prone Y-raise', m: 'Lower traps, rear delts', eq: 'Light dumbbells, incline bench', inc: 2.5, cues: ['Chest on a 30–45° bench', 'Thumbs up, raise arms into a Y', 'Lift to ear height, no shrug', 'Very light, 2 s pause at top'] },

  // ---- Core
  'pallof': { n: 'Pallof press', m: 'Anti-rotation core, obliques', eq: 'Cable at chest height', inc: 5, cues: ['Stand side-on to the cable', 'Press hands straight out, hold 2 s', 'Do not let the torso rotate', 'Reps per side'] },
  'hanging-knee': { n: 'Hanging knee raise', m: 'Lower abs, hip flexors, grip', eq: 'Pull-up bar or captain’s chair', inc: 0, cues: ['Curl the pelvis up, not just the knees', 'No swinging', 'Lower slowly', 'Straight legs to progress'] },
  'cable-crunch': { n: 'Kneeling cable crunch', m: 'Rectus abdominis', eq: 'Cable, rope at top', inc: 10, cues: ['Kneel, rope beside your head', 'Curl ribs toward hips', 'Hips stay still', 'Squeeze 1 s at the bottom'] },
  'dead-bug': { n: 'Dead bug', m: 'Deep core, anti-extension', eq: 'Mat', inc: 0, cues: ['Low back pressed into the floor', 'Extend opposite arm and leg slowly', 'Exhale fully as you reach', 'Reps per side'] },
  'side-plank': { n: 'Side plank', m: 'Obliques, glute med, QL', eq: 'Mat', inc: 0, type: 'time', cues: ['Elbow under shoulder', 'Hips high, body in a line', 'Top knee bend to scale', 'Seconds per side'] },
  'ab-wheel': { n: 'Ab wheel rollout', m: 'Anti-extension core, lats', eq: 'Ab wheel, mat', inc: 0, cues: ['Kneeling, hips tucked', 'Roll out only as far as you keep a flat back', 'Pull back with the abs', 'Short range is fine to start'] },
  'bird-dog': { n: 'Bird dog', m: 'Spinal stability, glutes', eq: 'Mat', inc: 0, cues: ['Hands under shoulders, knees under hips', 'Reach opposite arm and leg long', 'Pause 2 s, no hip rotation', 'Reps per side'] },

  // ---- Lower: bilateral squat pattern
  'leg-press': { n: 'Leg press', m: 'Quads, glutes', eq: 'Leg press machine', inc: 10, cues: ['Feet shoulder width, mid-platform', 'Lower until hips start to tuck, then stop', 'Knees track over toes', 'Do not lock the knees hard'] },
  'goblet-squat': { n: 'Goblet squat', m: 'Quads, glutes, core', eq: 'Dumbbell or kettlebell', inc: 5, cues: ['Hold the bell at your chest', 'Sit between your heels, chest tall', 'Knees out over toes', 'Drive up through the whole foot'] },
  'hack-squat': { n: 'Hack squat (or Smith squat)', m: 'Quads, glutes', eq: 'Hack squat machine or Smith machine', inc: 10, cues: ['Feet slightly forward on the platform', 'Back flat against the pad', 'Controlled 2–3 s descent', 'Stop short of lockout to keep tension'] },

  // ---- Lower: unilateral
  'bss': { n: 'Bulgarian split squat', m: 'Quads, glutes, hip stability', eq: 'Dumbbells, bench', inc: 5, cues: ['Rear foot laces on the bench', 'Front foot far enough that the knee stays near mid-foot', 'Drop the back knee straight down', 'Reps per leg; dumbbell weight is per hand'] },
  'reverse-lunge': { n: 'Dumbbell reverse lunge', m: 'Glutes, quads, hip stability', eq: 'Dumbbells', inc: 5, cues: ['Step back, not out to the side', 'Back knee lightly to the floor', 'Front shin near vertical', 'Reps per leg'] },
  'step-up': { n: 'Dumbbell step-up', m: 'Quads, glutes, knee control', eq: 'Dumbbells, knee-height box or bench', inc: 5, cues: ['Whole foot on the box', 'Drive through the top leg; minimise push from the back foot', 'Knee tracks over second toe', 'Reps per leg'] },
  'walking-lunge': { n: 'Walking lunge', m: 'Quads, glutes, balance', eq: 'Dumbbells or bodyweight', inc: 5, cues: ['Long stride, tall torso', 'Back knee near the floor', 'Push through the front heel', 'Reps per leg'] },
  'lateral-lunge': { n: 'Lateral lunge', m: 'Adductors, glutes, frontal-plane control', eq: 'Dumbbell or bodyweight', inc: 5, cues: ['Wide stance, sit back into one hip', 'Other leg stays straight', 'Knee tracks over toes', 'Reps per side'] },
  'sl-rdl': { n: 'Single-leg Romanian deadlift', m: 'Hamstrings, glutes, ankle/hip stability', eq: 'Dumbbell(s)', inc: 5, cues: ['Soft knee on the standing leg', 'Hinge, back leg reaches long behind', 'Hips stay square to the floor', 'Hold a rack lightly for balance if needed'] },

  // ---- Lower: hinge
  'rdl': { n: 'Romanian deadlift', m: 'Hamstrings, glutes, spinal erectors', eq: 'Barbell', inc: 10, cues: ['Soft knees, bar against the thighs', 'Push hips back until a strong hamstring stretch', 'Neutral spine, lats tight', 'Stand up by driving hips forward'] },
  'db-rdl': { n: 'Dumbbell Romanian deadlift', m: 'Hamstrings, glutes', eq: 'Dumbbells', inc: 5, cues: ['Bells slide down the front of the legs', 'Hips back, slight knee bend', 'Stop at the stretch, do not round', 'Squeeze glutes at the top'] },
  'trap-bar': { n: 'Trap bar deadlift', m: 'Glutes, quads, hamstrings, back', eq: 'Trap bar, plates', inc: 10, cues: ['Stand centred in the bar', 'Grip, chest up, lats tight', 'Push the floor away', 'Lower under control; reset each rep'] },
  'hip-thrust': { n: 'Barbell hip thrust', m: 'Glutes', eq: 'Barbell, bench, pad', inc: 10, cues: ['Upper back on the bench edge', 'Chin tucked, ribs down', 'Drive to full hip extension, pause', 'Shins vertical at the top'] },

  // ---- Hamstrings
  'seated-curl': { n: 'Seated leg curl', m: 'Hamstrings', eq: 'Seated leg curl machine', inc: 5, cues: ['Lean forward slightly for more stretch', 'Curl fully, pause', '3 s lowering', 'Thigh pad snug'] },
  'lying-curl': { n: 'Lying leg curl', m: 'Hamstrings', eq: 'Lying leg curl machine', inc: 5, cues: ['Hips pressed into the pad', 'Curl heels toward glutes', 'Slow lowering', 'No hip lift'] },
  'sl-curl': { n: 'Single-leg machine curl', m: 'Hamstrings (each side)', eq: 'Seated or lying curl machine', inc: 5, cues: ['One leg at a time to even out sides', 'Pause in the shortened position', 'Controlled lowering', 'Reps per leg'] },

  // ---- Hip stability
  'hip-abduction': { n: 'Machine hip abduction', m: 'Glute med/min', eq: 'Hip abduction machine', inc: 10, cues: ['Lean slightly forward for more glute', 'Push out, pause 1 s', 'Slow return', 'Key for IT band and knee tracking'] },
  'cable-abduction': { n: 'Standing cable hip abduction', m: 'Glute med', eq: 'Cable with ankle strap', inc: 2.5, cues: ['Hold the frame, stand tall', 'Lift the leg out to the side, toes forward', 'No trunk lean', 'Reps per leg'] },
  'copenhagen': { n: 'Copenhagen plank (short lever)', m: 'Adductors, obliques', eq: 'Bench, mat', inc: 0, type: 'time', cues: ['Top knee on the bench, bottom leg free', 'Lift hips into a line', 'Start with short holds', 'Seconds per side'] },
  'sl-bridge': { n: 'Single-leg glute bridge', m: 'Glutes, hamstrings, pelvic control', eq: 'Mat', inc: 0, cues: ['Heel close to the glutes', 'Drive hips up, keep pelvis level', 'Pause 2 s at the top', 'Reps per leg'] },

  // ---- Calves / tibialis
  'standing-calf': { n: 'Standing calf raise', m: 'Gastrocnemius, Achilles', eq: 'Calf machine or Smith machine with a step', inc: 10, cues: ['Full stretch at the bottom, pause 1 s', 'Rise high onto the big toe', 'No bouncing', 'Knees straight'] },
  'seated-calf': { n: 'Seated calf raise', m: 'Soleus', eq: 'Seated calf machine', inc: 10, cues: ['Knees at 90°', 'Deep stretch, pause', 'Drive all the way up', 'The soleus matters a lot for running'] },
  'sl-calf': { n: 'Single-leg dumbbell calf raise', m: 'Calves, ankle stability', eq: 'Dumbbell, step', inc: 5, cues: ['Hold a rail with the free hand', 'Heel drops below the step', 'Slow up and down', 'Reps per leg'] },
  'tib-raise': { n: 'Tibialis raise', m: 'Tibialis anterior (shin)', eq: 'Wall', inc: 0, cues: ['Back against a wall, heels 30–40 cm out', 'Lift toes as high as possible', 'Lower slowly', 'Helps shin and knee resilience'] },
  'seated-tib': { n: 'Seated dumbbell tibialis raise', m: 'Tibialis anterior', eq: 'Dumbbell held between feet, bench', inc: 2.5, cues: ['Sit on the bench edge, heels on the floor', 'Dumbbell held vertically between the feet', 'Pull toes up toward shins', 'Slow lowering'] },

  // ---- Carries / athletic
  'farmer-carry': { n: 'Farmer carry', m: 'Grip, traps, core', eq: 'Heavy dumbbells', inc: 5, type: 'carry', cues: ['Stand tall, shoulders down', 'Short quick steps', 'Do not let bells touch your legs', 'Log distance walked; dumbbell weight per hand'] },
  'suitcase-carry': { n: 'Suitcase carry', m: 'Obliques, QL, grip', eq: 'One heavy dumbbell', inc: 5, type: 'carry', cues: ['One bell in one hand', 'Stay perfectly upright', 'Switch hands halfway', 'Log distance walked'] },
  'db-swing': { n: 'Dumbbell swing', m: 'Glutes, hamstrings, power', eq: 'Dumbbell or kettlebell', inc: 5, cues: ['Hinge, hike the bell back between legs', 'Snap the hips to float it to chest height', 'Arms are just hooks', 'Crisp reps, stop before form fades'] },
  'box-squat-jump': { n: 'Low box jump (step down)', m: 'Power, landing control', eq: 'Low plyo box or step', inc: 0, cues: ['Low box only; this is about landing quality', 'Land softly, knees over toes', 'Step down, never jump down', 'Skip if IT band or knee is irritated'] },
};

// Strength templates. Each slot keeps its exercise for two training blocks; slots rotate on alternating blocks.
const STR = {
  A: { title: 'Upper-body strength', short: 'Upper', purpose: 'Build chest, back, shoulder and arm strength and size while keeping the shoulders healthy.', group: 'upper',
    slots: [
      { k: 'a1', pool: ['incline-db', 'flat-db', 'machine-chest'], sets: 3, lo: 8, hi: 12, rest: 120, rir: '1–2' },
      { k: 'a2', pool: ['lat-pulldown', 'pullup', 'neutral-pulldown'], sets: 3, lo: 8, hi: 12, rest: 120, rir: '1–2' },
      { k: 'a3', pool: ['seated-db-ohp', 'machine-ohp', 'landmine-press'], sets: 3, lo: 8, hi: 12, rest: 90, rir: '1–2' },
      { k: 'a4', pool: ['cs-db-row', 'cable-row', 'one-arm-row'], sets: 3, lo: 8, hi: 12, rest: 90, rir: '1–2' },
      { k: 'a5', ss: 'Superset', pool: ['db-curl', 'cable-curl', 'incline-curl'], sets: 3, lo: 10, hi: 15, rest: 60, rir: '1' },
      { k: 'a6', ss: 'Superset', pool: ['pushdown', 'oh-cable-ext', 'skullcrusher'], sets: 3, lo: 10, hi: 15, rest: 60, rir: '1' },
      { k: 'a7', pool: ['face-pull', 'cable-er', 'prone-y'], sets: 2, lo: 12, hi: 20, rest: 45, rir: '2–3' },
      { k: 'a8', pool: ['pallof', 'hanging-knee', 'cable-crunch'], sets: 2, lo: 10, hi: 15, rest: 45, rir: '2' },
    ] },
  B: { title: 'Lower-body strength', short: 'Lower', purpose: 'Strong quads, hamstrings, glutes and calves plus hip and shin resilience: the base for injury-resistant running and cycling.', group: 'legs',
    slots: [
      { k: 'b1', pool: ['leg-press', 'goblet-squat', 'hack-squat'], sets: 3, lo: 8, hi: 12, rest: 150, rir: '2' },
      { k: 'b2', pool: ['rdl', 'db-rdl', 'trap-bar'], sets: 3, lo: 6, hi: 10, rest: 150, rir: '2' },
      { k: 'b3', pool: ['bss', 'reverse-lunge', 'step-up'], sets: 3, lo: 8, hi: 12, rest: 90, rir: '2' },
      { k: 'b4', pool: ['seated-curl', 'lying-curl', 'sl-curl'], sets: 2, lo: 10, hi: 15, rest: 75, rir: '1–2' },
      { k: 'b5', pool: ['hip-abduction', 'cable-abduction', 'copenhagen'], sets: 2, lo: 12, hi: 20, rest: 45, rir: '2' },
      { k: 'b6', ss: 'Superset', pool: ['standing-calf', 'seated-calf', 'sl-calf'], sets: 3, lo: 10, hi: 15, rest: 60, rir: '1' },
      { k: 'b7', ss: 'Superset', pool: ['tib-raise', 'seated-tib'], sets: 2, lo: 15, hi: 25, rest: 45, rir: '2' },
      { k: 'b8', pool: ['side-plank', 'dead-bug', 'ab-wheel'], sets: 2, lo: 8, hi: 12, rest: 45, rir: '2' },
    ] },
  C: { title: 'Athletic full-body', short: 'Athletic', purpose: 'Lighter session: single-leg strength, trunk stability and joint resilience with short-rest supersets. Leave the gym feeling better than you arrived.', group: 'full',
    slots: [
      { k: 'c1', ss: 'Superset 1', pool: ['sl-rdl', 'lateral-lunge', 'walking-lunge'], sets: 3, lo: 8, hi: 12, rest: 60, rir: '3' },
      { k: 'c2', ss: 'Superset 1', pool: ['pushup', 'landmine-press', 'flat-db'], sets: 3, lo: 8, hi: 15, rest: 60, rir: '3' },
      { k: 'c3', ss: 'Superset 2', pool: ['sa-cable-row', 'one-arm-row', 'cable-row'], sets: 3, lo: 10, hi: 12, rest: 60, rir: '3' },
      { k: 'c4', ss: 'Superset 2', pool: ['db-swing', 'hip-thrust', 'box-squat-jump'], sets: 3, lo: 6, hi: 10, rest: 60, rir: '3' },
      { k: 'c5', ss: 'Finisher', pool: ['farmer-carry', 'suitcase-carry'], sets: 3, lo: 30, hi: 40, rest: 60, rir: '2' },
      { k: 'c6', ss: 'Finisher', pool: ['bird-dog', 'pallof', 'copenhagen', 'sl-bridge'], sets: 2, lo: 8, hi: 12, rest: 30, rir: '3' },
    ] },
  D: { title: 'Full-body strength', short: 'Full body', purpose: 'One exercise for each big movement: squat, push, hinge and pull, plus your trunk.', group: 'full',
    slots: [
      { k: 'd1', pool: ['goblet-squat', 'leg-press', 'hack-squat'], sets: 3, lo: 8, hi: 12, rest: 120, rir: '2' },
      { k: 'd2', pool: ['flat-db', 'machine-chest', 'incline-db'], sets: 3, lo: 8, hi: 12, rest: 90, rir: '2' },
      { k: 'd3', pool: ['db-rdl', 'rdl', 'hip-thrust'], sets: 3, lo: 8, hi: 12, rest: 120, rir: '2' },
      { k: 'd4', pool: ['lat-pulldown', 'cable-row', 'one-arm-row'], sets: 3, lo: 8, hi: 12, rest: 90, rir: '2' },
      { k: 'd5', pool: ['seated-db-ohp', 'machine-ohp', 'landmine-press'], sets: 2, lo: 8, hi: 12, rest: 90, rir: '2' },
      { k: 'd6', pool: ['dead-bug', 'pallof', 'cable-crunch'], sets: 2, lo: 8, hi: 12, rest: 45, rir: '2' },
    ] },
};

// Mobility routines: [name, dose, cue]
const MOB = {
  hips: { title: 'Hips and ankles', min: 12, purpose: 'Keep hips and ankles moving well for running and squatting.', drills: [
    ['90/90 hip switches', '2 × 8 each way', 'Sit tall, rotate knees side to side without hands if you can'],
    ['Half-kneeling hip flexor stretch', '2 × 45 s per side', 'Tuck the pelvis, squeeze the back glute, then lean in'],
    ['Knee-to-wall ankle rocks', '2 × 10 per side', 'Heel stays down, knee tracks over the second toe'],
    ['Adductor rock-backs', '2 × 8 per side', 'One leg out to the side, sit hips back slowly'],
    ['Deep goblet squat hold', '2 × 30 s', 'Light weight, elbows push knees out, breathe'],
  ] },
  thoracic: { title: 'Upper back and shoulders', min: 12, purpose: 'Thoracic rotation and shoulder range for a long swim stroke and healthy pressing.', drills: [
    ['Open books', '2 × 8 per side', 'Knees stacked on a foam roller, rotate the chest open'],
    ['Foam roller thoracic extensions', '2 × 8', 'Hands behind the head, extend over the roller at 3 spots'],
    ['Wall slides', '2 × 10', 'Back, head and forearms on the wall, slide up without arching'],
    ['Sleeper stretch', '2 × 30 s per side', 'Gentle pressure only'],
    ['Child’s pose lat stretch', '2 × 30 s per side', 'Walk hands to one side, sink the hips'],
  ] },
  itb: { title: 'Runner\u2019s maintenance', min: 15, purpose: 'Hip and glute control plus soft-tissue work that keeps knees and hips happy as running volume grows.', drills: [
    ['Foam roll glutes and TFL (front-outside hip)', '60 s per side', 'Roll the hip muscles, not the IT band itself'],
    ['Foam roll quads and calves', '60 s per side', 'Slow passes, pause on tender spots'],
    ['Side-lying hip abduction', '2 × 15 per side', 'Toes slightly down, leg slightly behind you'],
    ['Clamshells', '2 × 15 per side', 'Feet together, open the knee without rolling back'],
    ['Single-leg balance with reach', '2 × 30 s per side', 'Pelvis level, knee over the second toe'],
    ['Figure-four glute stretch', '45 s per side', 'Lying on your back, pull the leg in'],
  ] },
  recovery: { title: 'Full-body recovery flow', min: 15, purpose: 'Easy movement and breathing to speed recovery after a hard week.', drills: [
    ['Cat-cow', '10 slow reps', 'Move one vertebra at a time'],
    ['World’s greatest stretch', '5 per side', 'Lunge, elbow to instep, rotate and reach up'],
    ['Hamstring floss (lying, strap or towel)', '2 × 10 per side', 'Bend and straighten the knee gently'],
    ['Pigeon or figure-four stretch', '60 s per side', 'Breathe into the hip'],
    ['Thread the needle', '6 per side', 'From all fours, rotate the upper back'],
    ['Box breathing lying down', '2 min', '4 s in, 4 s hold, 4 s out, 4 s hold'],
  ] },
  post: { title: 'Post-ride hip opener', min: 10, purpose: 'Undo the bike position: hip flexors, quads and upper back.', drills: [
    ['Couch stretch', '60 s per side', 'Back knee against a bench, squeeze the glute'],
    ['Thoracic rotations on all fours', '8 per side', 'Hand behind the head, rotate up'],
    ['Standing quad stretch', '30 s per side', 'Knees together, pelvis tucked'],
    ['Calf stretch on a step', '45 s per side', 'Straight knee then bent knee'],
    ['Doorway pec stretch', '30 s per side', 'Elbow at shoulder height'],
  ] },
};

// How to do each mobility drill, step by step, shown under a routine. Keyed by the drill's name in MOB.
const HOW = {
  '90/90 hip switches': ['Sit on the floor, knees bent about 90°, feet wider than your hips, hands behind you if needed.', 'Let both knees drop to one side: the front leg and the back leg each make a 90° angle.', 'Sit tall, then lift the knees and rotate them over to the other side.', 'Keep it slow; try it without your hands once it gets easier.'],
  'Half-kneeling hip flexor stretch': ['Kneel on one knee (on a pad), the other foot flat in front, both knees at 90°.', 'Tuck your tailbone under and squeeze the glute of the kneeling leg.', 'Shift your hips forward a little until you feel a stretch at the front of the back hip.', 'Keep your chest up and don\u2019t arch your lower back.'],
  'Knee-to-wall ankle rocks': ['Face a wall in a short split stance, front toes a few inches from the wall.', 'Keeping the heel down, bend the front knee forward toward the wall.', 'Aim the knee over your second toe, tap or near the wall, then come back.', 'Move the foot further back as it gets easy.'],
  'Adductor rock-backs': ['Start on all fours, then straighten one leg out to the side, foot flat.', 'Keep your back flat and slowly push your hips back toward your heel.', 'Stop when you feel a stretch along the inner thigh of the straight leg, then rock forward.'],
  'Deep goblet squat hold': ['Hold a light dumbbell or kettlebell at your chest.', 'Squat down as deep as you comfortably can, heels on the floor.', 'Use your elbows to gently push your knees out, chest up.', 'Breathe slowly and relax into the bottom.'],
  'Open books': ['Lie on your side, knees bent and stacked on a foam roller or pillow, arms straight in front together.', 'Keeping the knees down, lift the top arm and open it across to the other side like a book.', 'Follow your hand with your eyes and let the chest rotate open; breathe out.', 'Bring the arm back over and repeat.'],
  'Foam roller thoracic extensions': ['Sit with a foam roller across your upper back, below the shoulder blades, knees bent.', 'Hands behind the head, elbows in, hips on the floor.', 'Lean back over the roller to extend your upper back, then come up.', 'Move the roller a little higher and repeat at 3 spots; not on the lower back.'],
  'Wall slides': ['Stand with your back, head and bottom against a wall, feet a little out.', 'Put your forearms and the backs of your hands on the wall in a goalpost (W) shape.', 'Slide your arms up the wall as far as you can without the lower back arching or the arms coming off.', 'Slide back down slowly.'],
  'Sleeper stretch': ['Lie on one side, the bottom arm out in front with the elbow bent 90°, fingers pointing up.', 'With the top hand, gently press the bottom forearm down toward the floor.', 'Stop at a light stretch at the back of the shoulder; never press into pain.'],
  'Child\u2019s pose lat stretch': ['Kneel, sit your hips back on your heels and reach your arms out in front on the floor.', 'Walk both hands over to one side.', 'Sink your hips back and down until you feel the stretch along the opposite side of your back.'],
  'Foam roll glutes and TFL (front-outside hip)': ['Glutes: sit on the roller, cross one ankle over the other knee, lean toward that side and roll slowly.', 'TFL: lie face down at an angle with the roller just below the front of the hip bone, on the outside.', 'Roll small, slow passes and pause on tender spots. Avoid rolling the side of the thigh itself.'],
  'Foam roll quads and calves': ['Quads: lie face down on your forearms with the roller under your thighs; roll from hip to just above the knee.', 'Calves: sit with the roller under your calves, hands behind you, hips up; cross one leg over for more pressure.', 'Go slowly and pause for a few breaths on tight spots.'],
  'Side-lying hip abduction': ['Lie on your side, bottom knee bent for balance, top leg straight.', 'Turn the top toes slightly down and keep the leg a little behind your body.', 'Lift the leg about a foot, lead with the heel, pause, then lower slowly.'],
  'Clamshells': ['Lie on your side, hips and knees bent about 45°, feet together, head on your arm.', 'Keeping the feet touching, lift the top knee as far as you can without the hips rolling back.', 'Pause, then lower slowly. A band above the knees makes it harder.'],
  'Single-leg balance with reach': ['Stand on one leg, knee soft, the other foot off the ground.', 'Keep your hips level and the standing knee over your second toe.', 'Slowly reach the free foot forward, to the side and behind, tapping lightly, without losing balance.'],
  'Figure-four glute stretch': ['Lie on your back, knees bent, feet flat.', 'Cross one ankle over the other knee, making a "4".', 'Reach through and hold behind the bottom thigh, and pull it toward your chest until you feel the stretch in the glute of the crossed leg.'],
  'Cat-cow': ['Start on all fours, hands under shoulders, knees under hips.', 'Cow: breathe in, let the belly drop, lift your chest and tailbone.', 'Cat: breathe out, round your back toward the ceiling, tuck your chin and tailbone.', 'Move slowly, one section of the spine at a time.'],
  'World\u2019s greatest stretch': ['Step one foot forward into a long lunge, back knee off the ground, hands on the floor inside the front foot.', 'Drop the elbow on the same side as the front foot down toward the instep.', 'Then rotate that arm up toward the ceiling, following it with your eyes.', 'Put the hand back down, step back and switch sides.'],
  'Hamstring floss (lying, strap or towel)': ['Lie on your back and loop a strap or towel around one foot.', 'Lift that leg up with the knee bent, holding the strap.', 'Slowly straighten the knee until you feel the hamstring, then bend it again; keep it gentle and rhythmic.'],
  'Pigeon or figure-four stretch': ['Pigeon: from all fours, bring one knee forward behind your wrist, the shin angled across, back leg straight behind.', 'Keep your hips square and lower your chest toward the floor as far as is comfortable.', 'Easier on the knee: lie on your back, cross one ankle over the other knee and pull that thigh toward your chest.'],
  'Thread the needle': ['Start on all fours.', 'Reach one arm up toward the ceiling, opening your chest.', 'Then sweep it under your body, between the other hand and knee, letting the shoulder and ear come toward the floor.', 'Come back and repeat, then switch sides.'],
  'Box breathing lying down': ['Lie on your back, knees bent, one hand on your belly.', 'Breathe in through your nose for 4 seconds.', 'Hold for 4, breathe out slowly for 4, hold for 4, and repeat.'],
  'Couch stretch': ['Kneel facing away from a bench or couch, and put one knee on the floor against it (on a pad), the shin up against the bench.', 'Put the other foot flat in front of you, like a lunge.', 'Squeeze the glute of the back leg and slowly bring your chest up until you feel the front of the thigh and hip.', 'Hold on to something for balance; go easy, it\u2019s strong.'],
  'Thoracic rotations on all fours': ['Start on all fours, then put one hand behind your head.', 'Rotate that elbow down toward the other arm.', 'Then rotate it up toward the ceiling as far as you can, following with your eyes; hips stay still.'],
  'Standing quad stretch': ['Stand tall, holding a wall for balance.', 'Bend one knee and hold that foot behind you.', 'Keep the knees together and tuck your pelvis under; pull the heel toward your bottom until you feel the front of the thigh.'],
  'Calf stretch on a step': ['Stand on the edge of a step on the balls of your feet, holding a rail.', 'Let one heel lower below the step with the knee straight, and hold.', 'Then bend that knee a little and keep the heel down to stretch the lower calf.'],
  'Doorway pec stretch': ['Stand in a doorway with one forearm on the frame, elbow at shoulder height, bent 90°.', 'Step forward through the doorway with the same-side foot.', 'Turn your chest slightly away until you feel a stretch across the front of the chest and shoulder.'],
};

const DRILLS = [
  ['Catch-up', 'one hand waits in front until the other arrives'],
  ['Fingertip drag', 'high elbow recovery, drag fingertips along the surface'],
  ['6-kick switch', 'six kicks on the side, then one stroke to switch sides'],
  ['Single-arm freestyle', 'other arm at your side, breathe to the non-working side'],
  ['Front sculling', 'arms extended, small figure-eight with hands, feel the water'],
  ['Fist drill', 'swim with closed fists to feel the forearm catch'],
  ['Side kick', 'lower arm extended, eyes down, long body line'],
  ['3-3-3', '3 strokes right arm, 3 left, 3 full stroke'],
];
