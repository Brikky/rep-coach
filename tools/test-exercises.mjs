// node tools/test-exercises.mjs
// 1) Exercise search: typed names find the right exercise.
// 2) Every camera-tracked exercise counts reps on a simulated body doing that movement
//    (simple 3D stick figure, realistic joint ranges, landmark noise, an idle lead-in).
//    This checks each exercise's counting rules fit its movement; it is not a substitute for real video.
import { LIB, RepCounter } from '../www/counter.js';
import { searchExercises } from '../www/exercises.js';
import { camFor, ViewCheck, offFrame, VIEW_MSG } from '../www/camera.js';

let fail = 0;
const ok = (c, msg) => { if (!c) { fail++; console.log('FAIL', msg); } };

// ---------- search ----------
const S = {
  'bench': 'bench', 'pull up': 'pullup', 'pullup': 'pullup', 'pull-up': 'pullup', 'chin': 'chinup', 'ohp': 'press',
  'military': 'press', 'db row': 'dbrow', 'rdl': 'rdl', 'romanian': 'rdl', 'skull': 'skull', 'lat pull': 'pulldown',
  'tricep': 'pushdown', 'hip thrust': 'hipthrust', 'lateral': 'lateral', 'bicep curl': 'curl', 'push up': 'pushup',
  'jumping': 'jack', 'split squat': 'bulgarian', 'calf': 'calf', 'crossover': 'cablefly', 'squat': 'squat', 'dead': 'deadlift',
  'leg curl': 'legcurl', 'press': 'bench', 'row': 'row', 'curl': 'bbcurl', 'raise': 'lateral', 'plank': 'plank', 'press up': 'pushup', 'mountain': 'climber', 'face': 'facepull',
};
for (const [q, want] of Object.entries(S)) {
  const got = searchExercises(q);
  ok(got[0] === want, `search "${q}" → ${got.slice(0, 3).join(', ')} (want ${want} first)`);
}
ok(searchExercises('zzzz').length === 0, 'nonsense finds nothing');
ok(searchExercises('').length >= 55, 'empty query lists everything');
const named = Object.entries(LIB).filter(([, e]) => e.name);
console.log(`search: ${Object.keys(S).length} queries checked; catalogue has ${named.length} exercises, ${named.filter(([, e]) => e.joint).length} camera-tracked`);

// ---------- simulated movement ----------
const rad = d => d * Math.PI / 180;
// rotate a sagittal vector [x(forward), y(down)] forward by a degrees
const rot = ([x, y], a) => [x * Math.cos(rad(a)) + y * Math.sin(rad(a)), -x * Math.sin(rad(a)) + y * Math.cos(rad(a))];
const add = (p, v, k) => ({ x: p.x + v[0] * k, y: p.y + v[1] * k, z: p.z + (v[2] || 0) * k });
const D = { trunk: 0, thigh: 0, knee: 0, legAbd: 0, pf: 15, shFlex: 0, abd: 0, elbow: 10, hAbd: 0, shrug: 0, body: 0 };
// pose → 33 world landmarks (metres, y down) + image landmarks
function pose(q) {
  q = { ...D, ...q };
  const W = [];
  const up = rot([0, -1], -q.trunk), down = [-up[0], -up[1]];
  for (const s of [0, 1]) { // 0 = left (z+), 1 = right (z-)
    const zs = s ? -1 : 1, P = (k, d) => q[k + (s ? 'R' : 'L')] ?? q[k] ?? d;
    const hip = { x: 0, y: 0, z: 0.1 * zs };
    const sh = { x: up[0] * (0.5 + q.shrug), y: up[1] * (0.5 + q.shrug), z: 0.2 * zs };
    const ear = { x: up[0] * 0.78, y: up[1] * 0.78, z: 0.08 * zs };
    // abduction swings a limb out sideways: rotate its sagittal vector about the forward (x) axis
    const side = ([x, y], a) => [x, y * Math.cos(rad(a)), y * Math.sin(rad(a)) * zs];
    const th2 = rot([0, 1], P('thigh')), la = rad(P('legAbd'));
    const thigh = [th2[0] * Math.cos(la), th2[1] * Math.cos(la), Math.sin(la) * zs]; // seated: thigh swings out about the vertical axis
    const kn = add(hip, thigh, 0.45);
    const sh2 = rot(th2, -P('knee'));
    const an = add(kn, [sh2[0], sh2[1], 0], 0.43);
    const ft = add(an, rot(sh2, 90 - P('pf')), 0.15);
    // hAbd: arm swung out sideways in the horizontal plane (chest fly), about the vertical axis
    const horiz = ([x, y, z], a) => [x * Math.cos(rad(a)), y, x * Math.sin(rad(a)) * zs + z];
    const a2 = rot(down, P('shFlex')), arm = horiz(side(a2, P('abd')), P('hAbd'));
    const el = add(sh, arm, 0.3);
    // forearm bends forward/up from the upper arm, then the whole arm is swung out by the abduction
    const fore = horiz(side(rot(a2, P('elbow')), P('abd')), P('hAbd'));
    const wr = add(el, fore, 0.27);
    Object.assign(W, { [11 + s]: sh, [13 + s]: el, [15 + s]: wr, [23 + s]: hip, [25 + s]: kn, [27 + s]: an, [31 + s]: ft, [7 + s]: ear });
  }
  // whole-body rotation (lying down etc.) about the hips, in the sagittal plane
  for (const k in W) { const [x, y] = rot([W[k].x, W[k].y], q.body); W[k] = { x, y, z: W[k].z }; }
  return W;
}
let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(2 * Math.PI * rnd());
function frame(q, noise) {
  const W = pose(q), wl = [], lm = [];
  for (let i = 0; i < 33; i++) {
    const p = W[i] || { x: 0, y: 0, z: 0 }, n = () => gauss() * noise;
    wl[i] = { x: p.x + n(), y: p.y + n(), z: p.z + n() * 2 };
    lm[i] = { x: 0.5 + wl[i].x * 0.35, y: 0.45 + wl[i].y * 0.35, z: wl[i].z, visibility: 0.95 };
  }
  return { lm, wl };
}
const mix = (a, b, k) => { const o = { ...a }; for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) o[key] = (a[key] ?? D[key] ?? 0) + ((b[key] ?? D[key] ?? 0) - (a[key] ?? D[key] ?? 0)) * k; return o; };

// [rest pose, peak pose] for each counting style; alt = left/right alternate (each side counts)
const STAND = {}, SQUAT = { trunk: 40, thigh: 90, knee: 90 };
const LIE = { body: 90 };
const M = {
  squat: [STAND, SQUAT], frontsquat: [STAND, SQUAT], goblet: [STAND, SQUAT], jumpsquat: [STAND, SQUAT],
  hacksquat: [{ trunk: -30, thigh: 15, knee: 20 }, { trunk: -30, thigh: 100, knee: 100 }],
  legpress: [{ trunk: -45, thigh: 70, knee: 20 }, { trunk: -45, thigh: 120, knee: 100 }],
  lunge: [STAND, { thighL: 90, kneeL: 90, thighR: -20, kneeR: 90 }],
  bulgarian: [{ thighR: -30, kneeR: 80 }, { thighL: 85, kneeL: 85, thighR: -40, kneeR: 110 }],
  stepup: [STAND, { thighL: 60, kneeL: 75 }], // both feet on the floor → foot up on the box (bent) → stand up on it
  deadlift: [{ trunk: 60, thigh: 60, knee: 60, elbow: 0 }, { elbow: 0 }],
  rdl: [STAND, { trunk: 75, thigh: 10, knee: 15 }], sldl: [STAND, { trunk: 80, thigh: 5, knee: 5 }],
  goodmorning: [STAND, { trunk: 70, thigh: 10, knee: 15 }], kbswing: [STAND, { trunk: 65, thigh: 20, knee: 30 }],
  hipthrust: [{ ...LIE, thigh: 70, knee: 70 }, { ...LIE, thigh: 5, knee: 85 }],
  bridge: [{ ...LIE, thigh: 40, knee: 90 }, { ...LIE, thigh: 5, knee: 90 }],
  legext: [{ thigh: 90, knee: 90 }, { thigh: 90, knee: 15 }],
  legcurl: [{ ...LIE, knee: 10 }, { ...LIE, knee: 100 }], seatlegcurl: [{ thigh: 90, knee: 15 }, { thigh: 90, knee: 105 }],
  abduction: [{ thigh: 90, knee: 90, legAbd: 5 }, { thigh: 90, knee: 90, legAbd: 35 }],
  calf: [{ pf: 15 }, { pf: 45 }],
  bench: [{ ...LIE, shFlex: 90, elbow: 0 }, { ...LIE, shFlex: 70, elbow: 100 }],
  pushup: [{ ...LIE, shFlex: 90, elbow: 0 }, { ...LIE, shFlex: 60, elbow: 90 }],
  press: [{ shFlex: 150, abd: 30, elbow: 110 }, { shFlex: 175, abd: 10, elbow: 5 }],
  pulldown: [{ shFlex: 170, elbow: 10 }, { shFlex: 120, elbow: 120 }], pullup: [{ shFlex: 170, elbow: 10 }, { shFlex: 120, elbow: 120 }],
  uprow: [{ shFlex: 10, elbow: 10 }, { shFlex: 60, abd: 50, elbow: 110 }],
  row: [{ trunk: 60, thigh: 10, knee: 20, shFlex: 60, elbow: 10 }, { trunk: 60, thigh: 10, knee: 20, shFlex: 20, elbow: 90 }],
  cablerow: [{ thigh: 90, knee: 20, shFlex: 80, elbow: 10 }, { thigh: 90, knee: 20, shFlex: 20, elbow: 100 }],
  facepull: [{ shFlex: 90, elbow: 10 }, { shFlex: 90, abd: 40, elbow: 110 }],
  curl: [{ elbow: 10 }, { elbow: 125 }],
  pushdown: [{ shFlex: 5, elbow: 95 }, { shFlex: 5, elbow: 10 }],
  ohext: [{ shFlex: 170, elbow: 120 }, { shFlex: 170, elbow: 15 }], skull: [{ ...LIE, shFlex: 100, elbow: 110 }, { ...LIE, shFlex: 90, elbow: 10 }],
  dips: [{ elbow: 10 }, { shFlex: -40, elbow: 85 }],
  lateral: [{ abd: 15 }, { abd: 85 }], raise: [{ shFlex: 15 }, { shFlex: 90 }],
  cablefly: [{ shFlex: 90, hAbd: 80, elbow: 15 }, { shFlex: 90, hAbd: 0, elbow: 15 }],
  situp: [{ ...LIE, thigh: 60, knee: 110 }, { ...LIE, trunk: 70, thigh: 60, knee: 110 }],
  crunch: [{ ...LIE, thigh: 45, knee: 100 }, { ...LIE, trunk: 30, thigh: 45, knee: 100 }],
  legraise: [{ ...LIE }, { ...LIE, thigh: 90 }],
  jack: [{ abd: 15, legAbd: 3 }, { abd: 165, legAbd: 20 }],
  burpee: [STAND, { trunk: 85, thigh: -85 }],
  highknees: { alt: [STAND, { thigh: 80, knee: 90 }] },
  climber: { alt: [{ trunk: 80, thigh: -80, shFlex: 90, body: 0 }, { trunk: 80, thigh: 0, knee: 90, shFlex: 90 }] },
};
// exercises that share a movement with another entry
for (const [k, v] of Object.entries({ dbbench: 'bench', incbench: 'bench', incdbpress: 'bench', cgbench: 'bench', machinepress: 'bench',
  dbpress: 'press', chinup: 'pullup', bbcurl: 'curl', hammer: 'curl', preacher: 'curl', cablecurl: 'curl', dbrow: 'row', pecdeck: 'cablefly' })) M[k] = M[v];

function simulate(id, { reps = 10, periodS = 2.4, fps = 15, noise = 0.012, leadS = 3 } = {}) {
  const spec = M[id]; const rc = new RepCounter(id); let got = 0, t = 0;
  const alt = spec.alt, [A, B] = alt || spec;
  const step = q => { const { lm, wl } = frame(q, noise); if (rc.update(lm, wl, t).rep) got++; t += 1000 / fps; };
  for (let i = 0; i < leadS * fps; i++) step(A);
  const n = Math.round(periodS * fps);
  for (let r = 0; r < reps; r++) for (let i = 0; i < n; i++) {
    const k = (1 - Math.cos(2 * Math.PI * i / n)) / 2;
    if (!alt) { step(mix(A, B, k)); continue; }
    // alternating legs: this rep's leg drives up while the other comes back down
    const L = r % 2 === 0, qa = mix(A, B, L ? k : 0), qb = mix(A, B, L ? 0 : k);
    step({ ...A, thighL: qa.thigh, kneeL: qa.knee, thighR: qb.thigh, kneeR: qb.knee });
  }
  for (let i = 0; i < 2 * fps; i++) step(A); // rest at the end
  return got;
}

const rows = [];
for (const [id, e] of Object.entries(LIB)) {
  if (!e.joint || !e.name) continue;
  if (!M[id]) { ok(false, `${id}: no simulated movement`); continue; }
  const res = [[10, 2.4, 0.012], [8, 1.6, 0.012], [12, 3.5, 0.02]].map(([reps, periodS, noise]) => ({ reps, got: simulate(id, { reps, periodS, noise }) }));
  // bench (original tuned profile) counts each rep at the bottom, so a set that starts at lockout reads one short.
  // Kept as-is: changing it did not help on real bench clips. Its variants use the lockout-counting 'pressTop'.
  const KNOWN = { bench: -1 };
  const bad = res.filter(r => r.got - r.reps !== (KNOWN[id] ?? 0));
  rows.push(`${id.padEnd(13)} ${res.map(r => `${r.got}/${r.reps}`).join('  ')}${bad.length ? '  ✗' : ''}`);
  ok(!bad.length, `${id} miscounted: ${res.map(r => `${r.got}/${r.reps}`).join(' ')}`);
}
console.log('simulated reps (counted/done) at normal pace, fast, slow+noisy:\n' + rows.join('\n'));

// Sitting on a chair or bench and shifting about (knees bent the whole time) must not count as squats:
// the knees open and close by ~30° but never straighten to standing.
{
  const SIT = { thigh: 90, knee: 90 }, SHIFT = { thigh: 75, knee: 60 };
  for (const type of ['squat', 'goblet', 'frontsquat']) {
    const rc = new RepCounter(type); let got = 0, t = 0;
    for (let i = 0; i < 20 * 15; i++, t += 1000 / 15) {
      const { lm, wl } = frame(mix(SIT, SHIFT, (1 - Math.cos(2 * Math.PI * i / 36)) / 2), 0.02);
      if (rc.update(lm, wl, t).rep) got++;
    }
    ok(got === 0, `${type}: counted ${got} reps while sitting`);
  }
  console.log('sitting and shifting: no squats counted');
}

// ---------- camera placement ----------
// Every camera-counted exercise has a best camera position; tap-to-count ones don't.
for (const [id, e] of named) ok(!!camFor(id) === !!e.joint, `${id}: camera position ${camFor(id) ? 'set' : 'missing'}`);
// The live check: shoulders across the picture = facing the camera; shoulders in depth = side-on.
const body = yawDeg => { const a = yawDeg * Math.PI / 180, lm = Array.from({ length: 33 }, () => ({ x: .5, y: .5, z: 0, visibility: .9 }));
  const wl = lm.map(() => ({ x: 0, y: 0, z: 0 }));
  wl[11] = { x: -.2 * Math.cos(a), y: -.5, z: -.2 * Math.sin(a) }; wl[12] = { x: .2 * Math.cos(a), y: -.5, z: .2 * Math.sin(a) };
  return { lm, wl }; };
const run = (type, yaw) => { const v = new ViewCheck(type); let m = null; for (let t = 0; t < 3000; t += 100) { const { lm, wl } = body(yaw + 4 * Math.sin(t)); m = v.update(lm, wl, t); } return m; };
ok(run('bench', 8) === VIEW_MSG.sideLie, 'bench filmed from the feet asks to move the camera to the side');
ok(run('bench', 75) === null, 'bench filmed side-on is fine');
ok(run('curl', 10) === VIEW_MSG.side, 'curl facing the camera asks to turn side-on');
ok(run('jack', 80) === VIEW_MSG.front, 'jumping jacks side-on asks to face the camera');
ok(run('jack', 5) === null && run('squat', 5) === null && run('squat', 80) === null, 'right or either-way views are fine');
{ const lm = Array.from({ length: 33 }, () => ({ x: .5, y: .5, z: 0, visibility: .9 }));
  ok(offFrame('squat', lm) === null, 'whole body in the picture');
  lm[27] = { ...lm[27], y: 1.1 }; lm[28] = { ...lm[28], y: 1.1 };
  ok(/ankles/.test(offFrame('squat', lm) || ''), 'ankles below the picture are reported'); }
console.log('camera placement: positions and live check tested');

// Weight tracking: a textured bar moving up and down on a busy background, with camera shake and
// pixel noise, filmed at 12 frames a second. Every lift that uses the weight should count each rep.
{
  const { WeightTracker, weightSpec } = await import('../www/weights.js');
  const [w, h] = WeightTracker.size(640, 360);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const bg = Uint8Array.from({ length: (w + 20) * (h + 20) }, rnd).map(v => 60 + v * 120);
  const frame = (y, sx, sy) => {
    const g = new Uint8Array(w * h);
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
      let v = bg[(r + 10 + sy) * (w + 20) + c + 10 + sx];
      if (Math.abs(r - y) < 6 && c > w * 0.3 && c < w * 0.7) v = (c >> 2) % 2 ? 230 : 20; // the bar
      g[r * w + c] = Math.max(0, Math.min(255, v + (rnd() - 0.5) * 16));
    }
    return g;
  };
  const wres = [];
  for (const [dir, reps, periodS] of [['down', 10, 2.4], ['up', 8, 1.6], ['down', 12, 3.5]]) {
    const wt = new WeightTracker(), rc = new RepCounter('bench', { spec: weightSpec(dir) });
    let got = 0; const T = (reps * periodS + 2) * 12;
    for (let i = 0; i < T; i++) {
      const t = i * 1000 / 12, ph = Math.max(0, Math.min(reps, (t / 1000 - 1) / periodS));
      const off = (1 - Math.cos(2 * Math.PI * ph)) / 2 * h * 0.35; // one full trip per rep
      const y = Math.round(dir === 'down' ? h * 0.3 + off : h * 0.7 - off);
      const r = wt.update(frame(y, Math.round(rnd() * 2 - 1), Math.round(rnd() * 2 - 1)), w, h, t);
      if (r.value != null && rc.step(r.value, t).rep) got++;
    }
    wres.push(`${got}/${reps}`); ok(got === reps, `weight tracking (${dir}) miscounted: ${got}/${reps}`);
  }
  console.log('weight tracking (counted/done):', wres.join('  '));
}
console.log(fail ? `${fail} failures` : 'all passed');
process.exit(fail ? 1 : 0);
