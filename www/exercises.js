// The exercise catalogue: the ~60 exercises people log most, each mapped to a way of counting reps.
//
// Popularity order follows StrengthLog's ranking of the most-logged exercises (share of all sets
// logged by 700,000+ users: https://www.strengthlog.com/most-popular-exercises/), topped up with the
// common bodyweight/home exercises that a gym-log ranking under-counts.
//
// Every entry is merged into counter.js's LIB at import time, so the rest of the app (and RepCounter)
// treat them exactly like the original exercises. The original LIB keys (squat, pushup, curl, press,
// bench, lunge, jack, situp, raise, row, manual) keep their tuned counting numbers; only their display
// names, aliases and popularity rank are set here.
//
// Counting fields (see counter.js): joint = [a, vertex, c] landmark groups whose angle is tracked;
// dir = which way the angle moves during the working half of the rep; amp = minimum range of motion
// (degrees) before counting starts; lim = how far the movement must reach; frac = how close to the
// ends of the range counts as "there"; both = average left and right (false = most-moved side wins).
// metric = a function (lm, src, side) => number when an angle isn't the right signal.
import { LIB, L } from './counter.js';

const hyp = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));
// Width ratios use whichever landmark set is passed (3D world landmarks when available).
// How far apart the wrists are, in shoulder widths ×100 (chest flies: wide → hands together).
const wristSpread = (lm, src) => 100 * hyp(src[15], src[16]) / (hyp(src[11], src[12]) || 1);
// How far apart the knees are, in thigh lengths ×100 (hip abduction machine). Thigh length is
// steadier than hip width, which is short and noisy in depth.
const kneeSpread = (lm, src) => 200 * hyp(src[25], src[26]) / (hyp(src[23], src[25]) + hyp(src[24], src[26]) || 1);
// Torso lean from vertical in the image, in degrees (0 = standing tall, 90 = lying flat; burpees).
const torsoLean = (lm, src, s) => {
  const sh = lm[L.sh[s]], hp = lm[L.hip[s]];
  return Math.abs(Math.atan2(Math.abs(sh.x - hp.x), hp.y - sh.y)) * 180 / Math.PI;
};

// Counting profiles shared by several exercises.
const ELBOW = ['sh', 'el', 'wr'], KNEE = ['hip', 'kn', 'an'], HIP = ['sh', 'hip', 'kn'], SHOULDER = ['hip', 'sh', 'wr'];
const P = {
  squat:     { ...pick(LIB.squat) },
  lunge:     { ...pick(LIB.lunge) },
  bench:     { ...pick(LIB.bench) },
  press:     { ...pick(LIB.press) },
  // presses that start with arms locked out (dumbbell/incline/machine): counted at lockout
  pressTop:  { joint: ELBOW, start: 150, end: 100, dir: 'down', amp: 40, lim: 120, frac: 0.3, both: true },
  row:       { ...pick(LIB.row) },
  curl:      { ...pick(LIB.curl) },
  pull:      { joint: ELBOW, start: 150, end: 90,  dir: 'down', amp: 45, lim: 110, frac: 0.3, both: true },
  cableRow:  { joint: ELBOW, start: 150, end: 100, dir: 'down', amp: 40, lim: 120, frac: 0.3, both: true },
  pushdown:  { joint: ELBOW, start: 90,  end: 155, dir: 'up',   amp: 40, lim: 145, frac: 0.3, both: true },
  overExt:   { joint: ELBOW, start: 70,  end: 150, dir: 'up',   amp: 45, lim: 135, frac: 0.3, both: true },
  dip:       { joint: ELBOW, start: 160, end: 100, dir: 'down', amp: 35, lim: 125, frac: 0.3, both: true },
  lateral:   { joint: SHOULDER, start: 25, end: 75, dir: 'up',  amp: 30, lim: 60,  frac: 0.3, both: true },
  fly:       { joint: ELBOW, metric: wristSpread, start: 250, end: 80, dir: 'down', amp: 80, lim: 150, frac: 0.3, both: true },
  legExt:    { joint: KNEE, start: 95,  end: 160, dir: 'up',   amp: 35, lim: 145, frac: 0.3, both: true },
  legCurl:   { joint: KNEE, start: 160, end: 90,  dir: 'down', amp: 40, lim: 120, frac: 0.3, both: true },
  legPress:  { joint: KNEE, start: 155, end: 95,  dir: 'down', amp: 35, lim: 120, frac: 0.3, both: true },
  splitSq:   { joint: KNEE, start: 155, end: 100, dir: 'down', amp: 30, lim: 130, frac: 0.3, both: false },
  deadlift:  { joint: HIP, start: 90,  end: 165, dir: 'up',   amp: 50, lim: 150, frac: 0.3, both: true },
  hinge:     { joint: HIP, start: 165, end: 110, dir: 'down', amp: 35, lim: 135, frac: 0.3, both: true },
  hipThrust: { joint: HIP, start: 120, end: 170, dir: 'up',   amp: 25, lim: 160, frac: 0.3, both: true },
  bridge:    { joint: HIP, start: 135, end: 170, dir: 'up',   amp: 18, lim: 160, frac: 0.35, both: true },
  abduct:    { joint: ['hip', 'kn', 'hip'], metric: kneeSpread, start: 60, end: 150, dir: 'up', amp: 40, lim: 110, frac: 0.3, both: true },
  calf:      { joint: ['kn', 'an', 'ft'], start: 110, end: 135, dir: 'up', amp: 12, lim: 120, frac: 0.35, both: true },
  crunch:    { joint: HIP, start: 125, end: 105, dir: 'down', amp: 12, lim: 140, frac: 0.4, both: true },
  legRaise:  { joint: HIP, start: 165, end: 100, dir: 'down', amp: 40, lim: 130, frac: 0.3, both: true },
  knees:     { joint: HIP, start: 165, end: 100, dir: 'down', amp: 35, lim: 135, frac: 0.35, both: false },
  burpee:    { joint: HIP, metric: torsoLean, start: 10, end: 75, dir: 'up', amp: 45, lim: 55, frac: 0.3, both: true },
  tap:       { joint: null },
};
function pick(o) { const { joint, start, end, dir, amp, lim, frac, both, metric } = o; return { joint, start, end, dir, amp, lim, frac, both, metric }; }

// [id, name, profile, tip, aliases]. Order = popularity (most-logged first).
// Keep each row on one line with plain '...' strings: tools/voice/lines.py reads names and tips from here
// to record the spoken lines (tips: verb first, one sentence where possible).
const LIST = [
  ['bench',        'Bench press',               'bench',    'Place the camera beside the bench at bench height.', 'barbell bench, flat bench, chest press'],
  ['squat',        'Squat',                     'squat',    'Stand side-on or facing the camera with your whole body in view.', 'back squat, barbell squat, bodyweight squat, air squat'],
  ['deadlift',     'Deadlift',                  'deadlift', 'Turn side-on to the camera with your whole body in view. A rep counts when you lower the bar back down.', 'conventional deadlift, sumo deadlift, trap bar deadlift'],
  ['pulldown',     'Lat pulldown',              'pull',     'Face the camera or turn side-on, with your arms and shoulders in view.', 'pulldown, cable pulldown, lat pull down'],
  ['press',        'Overhead press',            'press',    'Face the camera with your arms in view overhead.', 'shoulder press, military press, barbell press, ohp, standing press'],
  ['row',          'Barbell row',               'row',      'Turn side-on to the camera so it sees your elbow bend.', 'bent-over row, bent over row, pendlay row'],
  ['lateral',      'Lateral raise',             'lateral',  'Face the camera with your arms in view.', 'dumbbell lateral raise, side raise, side lateral, cable lateral raise'],
  ['legext',       'Leg extension',             'legExt',   'Turn side-on to the camera with hip to ankle in view.', 'quad extension, machine leg extension'],
  ['legpress',     'Leg press',                 'legPress', 'Turn side-on to the camera with hip, knee and ankle in view.', 'machine leg press, sled press'],
  ['bbcurl',       'Barbell curl',              'curl',     'Turn side-on to the camera so it sees your elbow bend.', 'ez bar curl, straight bar curl'],
  ['pushdown',     'Tricep pushdown',           'pushdown', 'Turn side-on to the camera so it sees your elbow bend.', 'triceps pushdown, cable pushdown, rope pushdown, tricep pressdown'],
  ['incdbpress',   'Incline dumbbell press',    'pressTop',    'Place the camera beside the bench at bench height.', 'incline db press, incline chest press'],
  ['curl',         'Dumbbell curl',             'curl',     'Turn side-on to the camera so it sees your elbow bend.', 'bicep curl, bicep curls, biceps curl, db curl, alternating curl'],
  ['pullup',       'Pull-up',                   'pull',     'Face the camera or turn side-on, with your arms and head in view.', 'pullup, pull ups, wide grip pull-up'],
  ['cablerow',     'Seated cable row',          'cableRow', 'Turn side-on to the camera so it sees your elbow bend.', 'cable row, seated row, close grip row, low row'],
  ['legcurl',      'Lying leg curl',            'legCurl',  'Turn side-on to the camera with hip to ankle in view.', 'hamstring curl, prone leg curl'],
  ['dbrow',        'Dumbbell row',              'row',      'Turn side-on to the camera so it sees your elbow bend.', 'one arm row, single arm row, db row, kroc row'],
  ['dbpress',      'Dumbbell shoulder press',   'press',    'Face the camera with your arms in view overhead.', 'db shoulder press, seated dumbbell press, arnold press'],
  ['rdl',          'Romanian deadlift',         'hinge',    'Turn side-on to the camera with your whole body in view.', 'rdl, romanian dead lift'],
  ['seatlegcurl',  'Seated leg curl',           'legCurl',  'Turn side-on to the camera with hip to ankle in view.', 'hamstring curl machine'],
  ['hammer',       'Hammer curl',               'curl',     'Turn side-on to the camera so it sees your elbow bend.', 'neutral grip curl, rope hammer curl'],
  ['cablefly',     'Cable chest fly',           'fly',      'Face the camera with both arms in view.', 'standing cable fly, cable crossover, cable flye'],
  ['dbbench',      'Dumbbell bench press',      'pressTop',    'Place the camera beside the bench at bench height.', 'dumbbell chest press, db bench, db press'],
  ['facepull',     'Face pull',                 'cableRow', 'Turn side-on to the camera so it sees your elbow bend.', 'rope face pull, cable face pull'],
  ['cgbench',      'Close-grip bench press',    'pressTop',    'Place the camera beside the bench at bench height.', 'close grip bench, cgbp'],
  ['hipthrust',    'Hip thrust',                'hipThrust','Turn side-on to the camera with shoulders to knees in view.', 'barbell hip thrust, glute thrust'],
  ['bulgarian',    'Bulgarian split squat',     'splitSq',  'Turn side-on to the camera with your whole body in view. Count one leg per set.', 'split squat, rear foot elevated split squat, rfess'],
  ['sldl',         'Stiff-legged deadlift',     'hinge',    'Turn side-on to the camera with your whole body in view.', 'stiff leg deadlift, sldl'],
  ['abduction',    'Hip abduction machine',     'abduct',   'Face the camera with your hips and knees in view.', 'hip abduction, abductor machine, outer thigh'],
  ['incbench',     'Incline bench press',       'pressTop',    'Place the camera beside the bench at bench height.', 'incline barbell press, incline press'],
  ['frontsquat',   'Front squat',               'squat',    'Stand side-on or facing the camera with your whole body in view.', 'barbell front squat'],
  ['goblet',       'Goblet squat',              'squat',    'Stand side-on or facing the camera with your whole body in view.', 'dumbbell squat, kettlebell squat'],
  ['hacksquat',    'Hack squat',                'legPress', 'Turn side-on to the camera with your whole body in view.', 'machine hack squat'],
  ['chinup',       'Chin-up',                   'pull',     'Face the camera or turn side-on, with your arms and head in view.', 'chinup, chin ups, underhand pull-up'],
  ['dips',         'Dips',                      'dip',      'Turn side-on to the camera so it sees your elbow bend.', 'dip, parallel bar dip, chest dip, tricep dip, bench dip'],
  ['skull',        'Skull crushers',            'overExt',  'Place the camera beside the bench at bench height.', 'skullcrusher, lying tricep extension, ez bar extension'],
  ['ohext',        'Overhead tricep extension', 'overExt',  'Turn side-on to the camera so it sees your elbow bend.', 'overhead triceps extension, french press, cable overhead extension'],
  ['preacher',     'Preacher curl',             'curl',     'Turn side-on to the camera so it sees your elbow bend.', 'ez bar preacher curl, machine curl'],
  ['cablecurl',    'Cable curl',                'curl',     'Turn side-on to the camera so it sees your elbow bend.', 'cable bicep curl'],
  ['machinepress', 'Machine chest press',       'pressTop',    'Turn side-on to the camera with your arms in view.', 'chest press machine, seated chest press'],
  ['pecdeck',      'Pec deck',                  'fly',      'Face the camera with both arms in view.', 'machine fly, pec fly, butterfly, dumbbell fly'],
  ['uprow',        'Upright row',               'pull',     'Face the camera with your arms in view.', 'upright rows, cable upright row'],
  ['calf',         'Calf raise',                'calf',     'Turn side-on to the camera with knee to toes in view.', 'standing calf raise, seated calf raise, calf raises'],
  ['lunge',        'Lunges',                    'lunge',    'Turn side-on to the camera with your whole body in view. Each leg counts as a rep.', 'lunge, walking lunge, reverse lunge, dumbbell lunge'],
  ['stepup',       'Step-ups',                  'splitSq',  'Turn side-on to the camera with your whole body in view. Each step counts as a rep.', 'step up, box step up'],
  ['bridge',       'Glute bridge',              'bridge',   'Turn side-on to the camera with shoulders to knees in view.', 'hip bridge, floor bridge, single leg bridge'],
  ['kbswing',      'Kettlebell swing',          'hinge',    'Turn side-on to the camera with your whole body in view.', 'kb swing, russian swing'],
  ['goodmorning',  'Good morning',              'hinge',    'Turn side-on to the camera with your whole body in view.', 'barbell good morning'],
  // bodyweight and home
  ['pushup',       'Push-ups',                  'pushup',   'Put the camera at floor level, side-on to you.', 'push up, pushup, press up, knee push-up'],
  ['situp',        'Sit-ups',                   'situp',    'Camera on the floor, side-on to you.', 'sit up, situp'],
  ['crunch',       'Crunches',                  'crunch',   'Camera on the floor, side-on to you.', 'crunch, ab crunch, cable crunch'],
  ['legraise',     'Leg raises',                'legRaise', 'Turn side-on to the camera with shoulders to knees in view.', 'lying leg raise, hanging leg raise, hanging knee raise, captain chair'],
  ['jack',         'Jumping jacks',             'jack',     'Face the camera, arms and legs in view.', 'star jumps, jumping jack'],
  ['burpee',       'Burpees',                   'burpee',   'Turn side-on to the camera with your whole body in view and room to jump.', 'burpee'],
  ['climber',      'Mountain climbers',         'knees',    'Turn side-on to the camera with your whole body in view. Each knee drive counts as a rep.', 'mountain climber'],
  ['highknees',    'High knees',                'knees',    'Face the camera or turn side-on with your whole body in view. Each knee counts as a rep.', 'high knee, running in place'],
  ['jumpsquat',    'Jump squats',               'squat',    'Stand side-on or facing the camera with your whole body in view.', 'squat jump, jumping squat'],
  ['raise',        'Front raise',               'raise',    'Side-on or facing the camera, arms in view.', 'front raises, dumbbell front raise, plate raise'],
  // not camera-tracked yet: tap +1 or just tap Set done
  ['plank',        'Plank',                     'tap',      'Hold for your target time, then tap Set done (set "reps" to the seconds you want).', 'plank hold, side plank, forearm plank'],
  ['russian',      'Russian twists',            'tap',      'Tap +1 for each rep, or tap Set done when you finish.', 'russian twist, seated twist'],
  ['shrug',        'Shrugs',                    'tap',      'Tap +1 for each rep, or tap Set done when you finish.', 'shrug, barbell shrug, dumbbell shrug, trap shrug'],
  ['boxjump',      'Box jumps',                 'tap',      'Tap +1 for each rep, or tap Set done when you finish.', 'box jump'],
];

const KEEP = new Set(['squat', 'pushup', 'curl', 'press', 'bench', 'lunge', 'jack', 'situp', 'raise', 'row']);
LIST.forEach(([id, name, prof, tip, aliases], rank) => {
  const extra = { rank, aliases: aliases ? aliases.split(',').map(s => s.trim()) : [] };
  // Tuned originals keep their numbers, name and tip from counter.js (their recorded voice lines use
  // those); the name in this list just becomes searchable.
  if (KEEP.has(id)) { extra.aliases.push(name); Object.assign(LIB[id], extra); }
  else LIB[id] = { ...(P[prof] || pick(LIB[prof])), name, tip, ...extra };
});
Object.assign(LIB.manual, { rank: 999, aliases: ['custom', 'other'] });

// ---------- search ----------
const norm = s => s.toLowerCase().replace(/[‐-―]/g, '-').replace(/\bdb\b/g, 'dumbbell').replace(/\bbb\b/g, 'barbell');
const words = s => norm(s).split(/[^a-z0-9]+/).filter(Boolean);
const compact = s => norm(s).replace(/[^a-z0-9]/g, '');

// Rank exercises in LIB (including any added later, e.g. taught exercises) for a typed query.
// Every typed word must start a word of the name or an alias, or the whole query (spaces and
// hyphens ignored) must appear inside one. Name matches beat alias matches; ties go to the more popular.
export function searchExercises(q, lib = LIB) {
  const qw = words(q), qc = compact(q);
  const out = [];
  for (const [id, e] of Object.entries(lib)) {
    if (!e?.name) continue;
    const rank = e.rank ?? 500;
    if (!qc) { out.push({ id, e, score: rank }); continue; }
    let best = Infinity;
    // tiers: name starts with it, a name word starts with it, the same two for an alias, then substrings
    [e.name, ...(e.aliases || [])].forEach((t, i) => {
      const tw = words(t), tc = compact(t), alias = i ? 2 : 0;
      let s;
      if (tc.startsWith(qc)) s = alias;
      else if (qw.every(w => tw.some(x => x.startsWith(w)))) s = alias + 1;
      else if (tc.includes(qc)) s = 4;
      else return;
      best = Math.min(best, s * 1000 + rank);
    });
    if (best < Infinity) out.push({ id, e, score: best });
  }
  return out.sort((a, b) => a.score - b.score).map(r => r.id);
}

export const tracked = id => !!LIB[id]?.joint;
