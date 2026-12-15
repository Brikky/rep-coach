// Checks "teach by demonstration" and personal tuning on hand-labelled clips.
// For each clip: the first 5 labelled reps are the demo (the user says "I did 5"), the rest of
// the clip is the next set. We learn from the demo and count the next set, and compare with
// the stock counter (for exercises the app already knows) and with the stock counter after
// personal tuning on the same demo.
//   DATA=../data node tools/teach-eval.mjs [classFilter]
// Manifest entries need { file, ex, expected, fps, cycles:[start,end,start,end,...] (frames) }.
import fs from 'fs';
import { LIB } from '../www/counter.js';
import { learn, tune, countReps, guessCount, describe } from '../www/learn.js';

const DATA = process.env.DATA || 'data', DEMO = +(process.env.DEMO || 5);
const MAP = { squat: 'squat', push_up: 'pushup', situp: 'situp', front_raise: 'raise', jump_jack: 'jack', bench_pressing: 'bench' };
const man = JSON.parse(fs.readFileSync(`${DATA}/clips.json`));
const filt = process.argv[2] || '';
const rows = [];
for (const c of man) {
  if (filt && c.ex !== filt) continue;
  const f = `${DATA}/` + c.file.replace('clips/', 'c15/').replace(/\.\w+$/, '.lite.json');
  if (!fs.existsSync(f)) continue;
  const d = JSON.parse(fs.readFileSync(f));
  const frames = d.frames.map((fr, i) => {
    const t = i * 1000 / d.fps; if (!fr) return { t };
    const lm = [], wl = []; d.ids.forEach((id, j) => { const a = fr[j]; lm[id] = { x: a[0], y: a[1], z: a[2], visibility: a[3] }; wl[id] = { x: a[4], y: a[5], z: a[6] }; });
    return { t, lm, wl };
  });
  const cyc = []; for (let i = 0; i + 1 < c.cycles.length; i += 2) cyc.push([c.cycles[i] / c.fps * 1000, c.cycles[i + 1] / c.fps * 1000]);
  if (cyc.length < DEMO + 3) continue;
  const t0 = Math.max(0, cyc[0][0] - 2000), tEnd = cyc[DEMO - 1][1] + 500;
  const demo = frames.filter(x => x.t >= t0 && x.t < tEnd);
  const rest = frames.filter(x => x.t >= tEnd);
  const restN = cyc.filter(([s]) => s >= tEnd - 300).length;
  const fit = learn([{ frames: demo, n: DEMO }]);
  const row = { clip: c.file.split('/')[1], ex: c.ex, restN, guess: guessCount(demo) };
  row.taught = fit ? countReps(fit.spec, rest) : 0;
  row.sig = fit ? describe(fit.spec) : '-';
  const k = MAP[c.ex];
  if (k) {
    row.stock = countReps(LIB[k], rest);
    const tn = tune(LIB[k], [{ frames: demo, n: DEMO }]);
    row.tuned = tn?.tune ? countReps({ ...LIB[k], ...tn.tune }, rest) : row.stock;
  }
  rows.push(row);
  if (process.env.V) console.log(JSON.stringify(row));
}
const agg = {};
const add = (ex, key, got, exp) => { if (got == null) return; const a = ((agg[ex] ??= {})[key] ??= { n: 0, w1: 0, abs: 0, rel: 0 }); a.n++; a.w1 += Math.abs(got - exp) <= 1; a.abs += Math.abs(got - exp); a.rel += Math.abs(got - exp) / Math.max(1, exp); };
for (const r of rows) for (const ex of [r.ex, 'ALL']) { add(ex, 'taught', r.taught, r.restN); add(ex, 'stock', r.stock, r.restN); add(ex, 'tuned', r.tuned, r.restN); add(ex, 'guess', r.guess, DEMO); }
const fmt = a => a ? `${a.w1}/${a.n} within 1, ${(100 * a.rel / a.n).toFixed(0)}% off` : '-';
for (const [ex, a] of Object.entries(agg)) console.log(ex.padEnd(15), '| taught:', fmt(a.taught).padEnd(24), '| stock:', fmt(a.stock).padEnd(24), '| tuned:', fmt(a.tuned).padEnd(24), '| demo count guess:', fmt(a.guess));
