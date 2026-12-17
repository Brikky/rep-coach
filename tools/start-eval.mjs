// Counts whole videos the way the app counts a set (www/setcount.js: body + weight + start gate),
// from the very first frame, so moves before the first rep (getting set up) are included.
// Prepare data with tools/weight-prep.py, then:
//   node tools/start-eval.mjs <RepCount dir> <idle dir> [gate=on|off|both]
// RepCount: whole-clip count vs the labelled count, and reps counted before the first labelled rep starts.
// Idle (people not exercising, one or more dirs separated by commas): every clip is counted as each tracked exercise; any rep is a false one.
import fs from 'fs';
import { LIB } from '../www/counter.js';
import '../www/exercises.js';
import { SetCount } from '../www/setcount.js';
import { WeightTracker } from '../www/weights.js';

const [rcDir, idleDir, gates = 'both'] = process.argv.slice(2);
const lmOf = fr => fr && fr.slice(0, 33).map(a => ({ x: a[0], y: a[1], z: a[2], visibility: a[3] }));
const wlOf = fr => fr && fr.slice(33).map(a => ({ x: a[0], y: a[1], z: a[2] }));
const load = (dir, c) => {
  const b = `${dir}/${c.name}`, [T, w, h] = JSON.parse(fs.readFileSync(b + '.small.json'));
  const px = fs.readFileSync(b + '.small.u8'), P = JSON.parse(fs.readFileSync(b + '.pose.json'));
  // The weight tracker sees the same thing whatever the exercise: run it once per clip.
  const wt = new WeightTracker(), W = [];
  for (let i = 0; i < T; i++) {
    const lm = lmOf(P[i]), hands = lm ? [15, 16].filter(k => lm[k].visibility > 0.5).map(k => lm[k]) : [];
    W.push(wt.update(new Uint8Array(px.buffer, px.byteOffset + i * w * h, w * h), w, h, i * 1000 / 12, hands));
  }
  // LEAD=n: n frames of holding the first frame's pose before the clip (standing ready before the first rep,
  // as you would after setting up; most RepCount clips are cut right at the first rep)
  const n = +(process.env.LEAD || 0);
  if (n && !c.idle && c.seg?.[0] < 1) { P.unshift(...Array(n).fill(P[0])); W.unshift(...Array(n).fill({ value: null })); if (c.seg) c.seg = c.seg.map(x => x + n / 12); return { name: c.name, T: T + n, w, h, P, W }; }
  return { name: c.name, T, w, h, P, W };
};
function run(d, ex, gate, from = 0, to = d.T) {
  const sc = new SetCount(ex, LIB[ex], { gate, ...JSON.parse(process.env.OPT || '{}') }), times = [];
  let reps = 0, openedAt = null, i = 0;
  if (sc.wt) sc.wt = { update: () => d.W[i] };
  for (i = from; i < to; i++) {
    const t = i * 1000 / 12, fr = d.P[i], lm = lmOf(fr), wl = wlOf(fr);
    const o = sc.frame(lm, wl, true, d.w, d.h, t);
    if (o.opened) openedAt = t / 1000;
    for (let k = 0; k < o.add; k++) times.push(t / 1000);
    reps += o.add;
  }
  return { reps, times, openedAt, how: sc.gate.how, body: sc.bReps, weight: sc.wReps };
}
const G = gates === 'both' ? [false, true] : [gates === 'on'];
const V = process.env.V;
if (rcDir && rcDir !== '-') {
  const man = JSON.parse(fs.readFileSync(`${rcDir}/clips.json`)).filter(c => c.seg);
  for (const gate of G) {
    const by = {};
    for (const c of man) {
      const d = load(rcDir, c), o = run(d, c.ex, gate);
      const early = o.times.filter(x => x < c.seg[0] - 0.3).length, e = Math.abs(o.reps - c.count);
      const s = by[c.ex] ??= { n: 0, w1: 0, rel: 0, early: 0, earlyClips: 0, lead: 0 };
      s.n++; s.w1 += e <= 1; s.rel += e / Math.max(1, c.count); s.early += early; s.earlyClips += early > 0; s.lead += c.seg[0] > 2;
      if (V) console.log(JSON.stringify({ clip: c.name, ex: c.ex, exp: c.count, got: o.reps, early, start: +c.seg[0].toFixed(1), opened: o.openedAt?.toFixed(1), how: o.how }));
    }
    console.log(`RepCount, whole clips, gate ${gate ? 'on' : 'off'}`);
    for (const [k, s] of Object.entries(by)) console.log(' ', k.padEnd(7), `n=${s.n} within1=${s.w1} relErr=${(100 * s.rel / s.n).toFixed(0)}%  early reps=${s.early} in ${s.earlyClips} clips (${s.lead} clips have 2 s+ before the first rep)`);
  }
}
if (idleDir) {
  // several sets of clips can be given, comma-separated
  const data = idleDir.split(',').flatMap(dir => JSON.parse(fs.readFileSync(`${dir}/clips.json`)).map(c => load(dir, c))).filter(d => d.P.filter(Boolean).length > d.T * 0.3); // a person in view
  const EX = ['squat', 'curl', 'press', 'bench', 'raise', 'row', 'lunge', 'pushup', 'jack', 'situp'];
  for (const gate of G) {
    let tot = 0, line = [];
    for (const ex of EX) {
      let n = 0, clips = 0;
      data.forEach(d => { const o = run(d, ex, gate), r = o.reps; n += r; clips += r > 0; if (V && r) console.log(ex, d.name, r, 'body', o.body, 'weight', o.weight, o.how); });
      tot += n; line.push(`${ex} ${n} (${clips})`);
    }
    console.log(`Idle clips (${data.length} with a person), gate ${gate ? 'on' : 'off'}: false reps ${tot}. By exercise, reps (clips): ${line.join(', ')}`);
  }
}
