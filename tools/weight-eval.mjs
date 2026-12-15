// Compare counting from body tracking, from the weight, and both combined (what the app does)
// on labelled videos. Prepare the data with tools/weight-prep.py, then:
//   node tools/weight-eval.mjs <data dir> [exercise] [V=1 for every clip]
// Each clip is counted only over its labelled reps (plus 1 s either side), like a set started and
// ended in the app. Frames are 12 per second, like the app during a set.
import fs from 'fs';
import { RepCounter, LIB } from '../www/counter.js';
import '../www/exercises.js';
import { WeightTracker, weightSpec, combineReps, weightRepOk } from '../www/weights.js';
const [dir = 'data/weights', only = ''] = process.argv.slice(2);
const man = JSON.parse(fs.readFileSync(`${dir}/clips.json`));
const by = {};
for (const c of man) {
  if (!c.seg || (only && c.ex !== only)) continue;
  const b = `${dir}/${c.name}`, [T, w, h] = JSON.parse(fs.readFileSync(b + '.small.json'));
  const px = fs.readFileSync(b + '.small.u8'), P = JSON.parse(fs.readFileSync(b + '.pose.json'));
  const a0 = Math.floor(Math.max(0, c.seg[0] - 1) * 12), a1 = Math.min(T, Math.floor((c.seg[1] + 1) * 12));
  const body = new RepCounter(c.ex), wt = new WeightTracker(), wc = new RepCounter(c.ex, { spec: weightSpec(LIB[c.ex].weight) });
  let nb = 0, nw = 0, shown = 0;
  for (let i = a0; i < a1; i++) {
    const t = i * 1000 / 12, fr = P[i];
    let lm, wl;
    if (fr) { lm = fr.slice(0, 33).map(a => ({ x: a[0], y: a[1], z: a[2], visibility: a[3] })); wl = fr.slice(33).map(a => ({ x: a[0], y: a[1], z: a[2] })); }
    const b = body.update(lm, wl, t);
    if (b.rep) nb++;
    const seen = !!lm && !b.warn;
    const hands = lm ? [15, 16].filter(k => lm[k].visibility > 0.5).map(k => lm[k]) : [];
    const r = wt.update(new Uint8Array(px.buffer, px.byteOffset + i * w * h, w * h), w, h, t, hands);
    if (r.value != null && wc.step(r.value, t).rep && weightRepOk(LIB[c.ex], seen, body.active)) nw++;
    shown = Math.max(shown, combineReps(nb, nw)); // the app never takes a rep back
  }
  const row = { clip: c.name, exp: c.count, body: nb, weight: nw, app: shown };
  if (process.env.V) console.log(JSON.stringify(row));
  const s = by[c.ex] ??= { n: 0 };
  s.n++;
  for (const k of ['body', 'weight', 'app']) {
    const e = Math.abs(row[k] - c.count);
    s[k] ??= { w1: 0, rel: 0 }; s[k].w1 += e <= 1; s[k].rel += e / Math.max(1, c.count);
  }
}
for (const [ex, s] of Object.entries(by)) console.log(ex.padEnd(7), `n=${s.n}`,
  ...['body', 'weight', 'app'].map(k => `${k}: ${s[k].w1} within 1, ${(100 * s[k].rel / s.n).toFixed(0)}% off`).join(' | ').split('|'));
