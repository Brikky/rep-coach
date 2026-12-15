// Learning rep counting from the user's own movement.
//
// Two uses:
//  1. Teach a new exercise: the user does a few reps, taps Done and says how many they did.
//     We try every signal the counter can watch (each joint angle, and a few body heights),
//     replay the recording through the real counter with a grid of thresholds, and keep the
//     signal and thresholds that reproduce the user's count most reliably.
//  2. Personal tuning of a built-in exercise: after a set, the user confirms (or fixes) the
//     count. The same search, limited to that exercise's own signal, re-fits its thresholds
//     to this person's range of motion across their last few sets.
//
// Everything runs on the device. Recordings are kept as compact landmark arrays, never video.

import { RepCounter } from './counter.js';

// Landmarks we keep: shoulders, elbows, wrists, hips, knees, ankles (left, right).
export const IDS = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
const R = x => Math.round(x * 1000) / 1000;

// One frame → [t, x,y,z,vis, wx,wy,wz, ...] (or [t] when no person was seen).
export function pack(lm, wl, t) {
  const f = [Math.round(t)];
  if (!lm) return f;
  for (const k of IDS) { const a = lm[k], w = wl?.[k]; f.push(R(a.x), R(a.y), R(a.z || 0), R(a.visibility ?? 0), w ? R(w.x) : 0, w ? R(w.y) : 0, w ? R(w.z) : 0); }
  return f;
}
export function unpack(f) {
  if (f.length < 2) return { t: f[0] };
  const lm = [], wl = [];
  IDS.forEach((k, i) => { const o = 1 + i * 7; lm[k] = { x: f[o], y: f[o + 1], z: f[o + 2], visibility: f[o + 3] }; wl[k] = { x: f[o + 4], y: f[o + 5], z: f[o + 6] }; });
  return { t: f[0], lm, wl: f[5] || f[6] || f[7] ? wl : undefined };
}

// Signals a taught exercise can follow. Angles are measured in 3D, so they hold up when the
// camera moves a little between sessions; heights are in image space, for whole-body moves.
export const SIGNALS = [
  { sig: 'elbow',    label: 'elbow bend',      joint: ['sh', 'el', 'wr'] },
  { sig: 'shoulder', label: 'arm raise',       joint: ['hip', 'sh', 'wr'] },
  { sig: 'hip',      label: 'hip bend',        joint: ['sh', 'hip', 'kn'] },
  { sig: 'knee',     label: 'knee bend',       joint: ['hip', 'kn', 'an'] },
  { sig: 'rise',     label: 'hand-to-shoulder height', joint: ['sh', 'hip', 'wr'], metric: 'rise' },
  { sig: 'shY',      label: 'shoulder height', joint: ['hip', 'sh', 'el'], metric: 'y' },
  { sig: 'hipY',     label: 'hip height',      joint: ['sh', 'hip', 'kn'], metric: 'y' },
  { sig: 'wrY',      label: 'hand height',     joint: ['el', 'wr', 'sh'], metric: 'y' },
];

const quant = (v, q) => { const s = [...v].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.max(0, Math.floor(q * (s.length - 1))))]; };
const median = v => quant(v, 0.5);

// Raw signal over a recording (null where the needed joints were out of view), lightly smoothed.
function series(spec, frames) {
  const rc = new RepCounter('custom', { spec: { ...spec, amp: 0 } });
  let e = null;
  return frames.map(f => {
    if (!f.lm) return null;
    const m = rc.measure(f.lm, f.wl);
    if (m.a == null || !isFinite(m.a)) return null;
    e = e == null ? m.a : e * 0.5 + m.a * 0.5;
    return e;
  });
}

function stats(vals, frames) {
  const v = vals.filter(x => x != null);
  if (v.length < 10) return null;
  const lo = quant(v, 0.05), hi = quant(v, 0.95), range = hi - lo;
  const d = []; for (let i = 1; i < vals.length; i++) if (vals[i] != null && vals[i - 1] != null) d.push(Math.abs(vals[i] - vals[i - 1]));
  const noise = median(d) || 1e-6;
  // Which end of the range does the user start (and rest) at? That end is "start"; the counter
  // counts trips to the other end and back.
  const t0 = frames.find((f, i) => vals[i] != null)?.t ?? 0;
  const first = vals.filter((x, i) => x != null && frames[i].t - t0 < 800);
  const s0 = median(first.length ? first : v);
  return { lo, hi, range, snr: range / noise, cover: v.length / vals.length, start: s0 };
}

export function countReps(spec, frames) {
  const rc = new RepCounter('custom', { spec });
  let n = 0;
  for (const f of frames) if (rc.update(f.lm, f.wl, f.t).rep) n++;
  return n;
}

// The threshold grid. k: how much of the learned range a rep must cover before counting arms;
// q: how deep (as a share of the range) a rep must reach; f: how close to each end of the
// recent range counts as "there".
const GRID = []; for (const k of [0.3, 0.45, 0.6]) for (const q of [0.45, 0.6, 0.75]) for (const f of [0.2, 0.3, 0.4]) GRID.push({ k, q, f });
const CENTER = { k: 0.45, q: 0.6, f: 0.3 };

function specFrom(base, st, g, tempo) {
  const down = base.dir === 'down';
  return {
    ...base,
    amp: +(g.k * st.range).toFixed(2),
    lim: +(down ? st.lo + (1 - g.q) * st.range : st.hi - (1 - g.q) * st.range).toFixed(2),
    frac: g.f,
    win: Math.round(Math.min(20000, Math.max(6000, 3 * tempo))),
    minRep: Math.round(Math.min(1500, Math.max(250, 0.35 * tempo))),
  };
}

// recs: [{ frames:[{t,lm,wl}], n }]. opts.only: a base spec whose signal (joint, metric, both,
// dir) is kept fixed — personal tuning of a built-in exercise. Returns the best spec with a
// score, or null when nothing in the recording moves like reps.
export function learn(recs, opts = {}) {
  recs = recs.filter(r => r.frames.length > 10 && r.n > 0);
  if (!recs.length) return null;
  const tempo = median(recs.map(r => (r.frames.at(-1).t - r.frames[0].t) / r.n));
  const bases = [];
  if (opts.only) bases.push({ ...opts.only });
  else for (const s of SIGNALS) for (const both of [true, false]) bases.push({ ...s, both });
  let best = null;
  for (const b of bases) {
    // Pool the per-recording stats: thresholds are relative to this person's range.
    const ss = recs.map(r => { const v = series(b, r.frames); return stats(v, r.frames); });
    if (ss.some(s => !s || s.range <= 0)) continue;
    const st = { lo: median(ss.map(s => s.lo)), hi: median(ss.map(s => s.hi)), snr: median(ss.map(s => s.snr)), cover: Math.min(...ss.map(s => s.cover)) };
    st.range = st.hi - st.lo;
    if (st.cover < 0.6 || st.snr < 3) continue;
    const spec = { ...b };
    if (!opts.only) spec.dir = median(ss.map(s => (s.start - s.lo) / (s.range || 1))) > 0.5 ? 'down' : 'up';
    const res = GRID.map(g => {
      const sp = specFrom(spec, st, g, tempo);
      const err = recs.reduce((e, r) => e + Math.abs(countReps(sp, r.frames) - r.n), 0);
      return { g, sp, err };
    });
    const minErr = Math.min(...res.map(r => r.err));
    const plateau = res.filter(r => r.err === minErr).length / GRID.length;
    // Fewest miscounts first; then thresholds that work over a wide band (robust to the next
    // set being a bit different); then a clean, well-visible signal. Small nudges favour 3D
    // angles and moving both sides together, which travel better between sessions.
    const score = -2 * minErr / recs.reduce((a, r) => a + r.n, 0) * 10 + 2 * plateau + 0.5 * Math.log(st.snr) + 2 * st.cover
      + (b.metric ? 0 : 0.3) + (b.both ? 0.2 : 0);
    if (!best || score > best.score) {
      // Among the thresholds that fit best, take the one nearest the middle of the grid.
      const pick = res.filter(r => r.err === minErr).sort((a, z) => dist(a.g) - dist(z.g))[0];
      best = { score, err: minErr, plateau, snr: st.snr, spec: pick.sp };
    }
  }
  return best;
}
const dist = g => Math.abs(g.k - CENTER.k) / 0.15 + Math.abs(g.q - CENTER.q) / 0.15 + Math.abs(g.f - CENTER.f) / 0.1;

// Best guess at how many reps are in a recording, to pre-fill the "how many did you do?" box.
// Picks the signal that repeats most regularly (autocorrelation), then counts it at that tempo.
export function guessCount(frames) {
  let best = null;
  const dt = frames.length > 1 ? (frames.at(-1).t - frames[0].t) / (frames.length - 1) : 66;
  for (const s of SIGNALS) {
    const b = { ...s, both: true }, v = series(b, frames), st = stats(v, frames);
    if (!st || st.cover < 0.6 || st.snr < 3) continue;
    const per = period(v, dt);
    if (!per) continue;
    b.dir = (st.start - st.lo) / (st.range || 1) > 0.5 ? 'down' : 'up';
    const n = countReps(specFrom(b, st, CENTER, per.ms), frames);
    const score = per.r + 0.1 * Math.log(st.snr) + (b.metric ? 0 : 0.05);
    if (n >= 2 && (!best || score > best.score)) best = { score, n };
  }
  return best?.n ?? 0;
}
// Strongest repeat period of a series (gaps filled), as { ms, r } with r the autocorrelation there.
function period(v, dt) {
  let last = v.find(x => x != null); if (last == null) return null;
  const x = v.map(a => (a == null ? last : (last = a)));
  const m = x.reduce((a, b) => a + b, 0) / x.length, y = x.map(a => a - m);
  const e = y.reduce((a, b) => a + b * b, 0) || 1;
  let best = null;
  const lo = Math.max(2, Math.round(500 / dt)), hi = Math.min(Math.floor(y.length / 2), Math.round(10000 / dt));
  for (let L = lo; L <= hi; L++) {
    let c = 0; for (let i = 0; i + L < y.length; i++) c += y[i] * y[i + L];
    const r = c / e * y.length / (y.length - L);
    if (!best || r > best.r) best = { L, r };
  }
  return best && best.r > 0.2 ? { ms: best.L * dt, r: best.r } : null;
}

// Personal tuning for a built-in exercise: keep its signal, refit its thresholds, and only
// accept the result if it counts the user's recent sets better than the stock settings do.
export function tune(base, recs) {
  if (!base?.joint) return null;
  recs = recs.filter(r => r.frames.length > 10 && r.n > 0);
  if (!recs.length) return null;
  const stockErr = recs.reduce((e, r) => e + Math.abs(countReps(base, r.frames) - r.n), 0);
  const fit = learn(recs, { only: base });
  // Only switch when it clearly helps: a one-rep difference on a handful of reps is as likely
  // to be noise in the recording as a real mismatch, and over-fitting it makes the next set worse.
  if (!fit || stockErr - fit.err < 2) return { keep: true, stockErr };
  const { amp, lim, frac, win, minRep } = fit.spec;
  // Never tune much more sensitive than stock: a set recorded while sitting or fidgeting has a
  // small range, and fitting it would make tiny movements count as reps.
  return { tune: { amp: Math.max(amp, +(0.6 * base.amp).toFixed(2)), lim, frac, win, minRep }, err: fit.err, stockErr };
}

export const describe = spec => {
  const s = SIGNALS.find(x => x.sig === spec.sig);
  return s ? `${s.label}${spec.both ? '' : ' (either side)'}` : 'movement';
};
