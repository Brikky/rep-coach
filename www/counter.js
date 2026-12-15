// Rep counting shared by the app (index.html) and the video test rig (test.html).
// Each tracked exercise watches one joint angle. A rep = moving from the "start" zone
// into the "end" zone and back to "start". Angles are measured in 3D (MediaPipe world
// landmarks) when available, so they don't depend much on where the camera stands.

// MediaPipe landmark ids [left, right]
export const L = { sh: [11, 12], el: [13, 14], wr: [15, 16], hip: [23, 24], kn: [25, 26], an: [27, 28], ft: [31, 32] };
const PART = { hip: 'hips', kn: 'knees', an: 'ankles', sh: 'shoulders', el: 'elbows', wr: 'wrists', ft: 'feet' };

export const LIB = {
  squat:  { name: 'Squats',         joint: ['hip', 'kn', 'an'], start: 155, end: 110, dir: 'down', amp: 25, lim: 140, top: 140, frac: 0.3, both: true, weight: 'down', tip: 'Stand side-on or face the camera, with your whole body in view.' },
  pushup: { name: 'Push-ups',       joint: ['sh', 'el', 'wr'],  start: 145, end: 100, dir: 'down', amp: 20, lim: 145, frac: 0.4, both: true,  tip: 'Put the camera on the floor, side-on to you.' },
  curl:   { name: 'Bicep curls',    joint: ['sh', 'el', 'wr'],  start: 135, end: 70,  dir: 'down', amp: 40, lim: 100, both: false, weight: 'up', tip: 'Stand side-on so the camera sees your elbow bend.' },
  press:  { name: 'Shoulder press', joint: ['sh', 'el', 'wr'],  start: 100, end: 150, dir: 'up', amp: 30, lim: 130, frac: 0.3,   both: true, weight: 'up', tip: 'Face the camera with your arms in view overhead.' },
  bench:  { name: 'Bench press',    joint: ['sh', 'el', 'wr'],  start: 100, end: 150, dir: 'up',   amp: 40, lim: 130, frac: 0.3, both: true, weight: 'down', tip: 'Place the camera beside the bench at bench height.' },
  lunge:  { name: 'Lunges',         joint: ['hip', 'kn', 'an'], start: 155, end: 115, dir: 'down', amp: 30, lim: 140, both: false, tip: 'Stand side-on with your whole body in view. Each leg counts as a rep.' },
  jack:   { name: 'Jumping jacks',  joint: ['hip', 'sh', 'wr'], start: 50,  end: 130, dir: 'up', amp: 30, lim: 90, frac: 0.35,   both: true,  tip: 'Face the camera with your arms and legs in view.' },
  situp:  { name: 'Sit-ups',        joint: ['sh', 'hip', 'kn'], start: 115, end: 80,  dir: 'down', amp: 20, lim: 140, frac: 0.4, both: true,  tip: 'Put the camera on the floor, side-on to you.' },
  raise:  { name: 'Front raises',   joint: ['hip', 'sh', 'wr'], start: 35,  end: 75,  dir: 'up', amp: 20, lim: 50, frac: 0.3,   both: true, weight: 'up',  tip: 'Stand side-on or face the camera, with your arms in view.' },
  row:    { name: 'Bent-over rows', joint: ['sh', 'el', 'wr'],  start: 140, end: 100, dir: 'down', amp: 25, lim: 130, both: true, weight: 'up',  tip: 'Stand side-on so the camera sees your elbow bend.' },
  manual: { name: 'Other exercise', joint: null, tip: 'Tap plus one after each rep, then Set done.' }
};

function ang3(a, b, c, z = true) {
  const dz = (p, q) => z ? (p.z || 0) - (q.z || 0) : 0;
  const u = [a.x - b.x, a.y - b.y, dz(a, b)], v = [c.x - b.x, c.y - b.y, dz(c, b)];
  const d = u[0] * v[0] + u[1] * v[1] + u[2] * v[2], n = Math.hypot(...u) * Math.hypot(...v);
  return n ? Math.acos(Math.max(-1, Math.min(1, d / n))) * 180 / Math.PI : 180;
}
const vis = p => p?.visibility ?? 0;

// weight: count from the weight's movement too (see weights.js); its value is which way the
// weight goes first from where the set starts.

// Exercises the user taught by demonstration, and personal tuning of built-in ones
// (learned from the user's own sets, see learn.js). Both live on the device.
export function addCustom(id, spec) { LIB[id] = { ...spec, custom: true }; }
export function specFor(type, tune) { const b = LIB[type]; return b && tune ? { ...b, ...tune } : b; }

export class RepCounter {
  // type: a LIB key; opt.spec overrides the exercise definition (custom or personally tuned)
  constructor(type, opt = {}) {
    this.type = type; this.p = opt.spec || LIB[type];
    this.opt = { minRepMs: this.p?.minRep ?? 350, alpha: 0.5, use3d: true, mode: 'adaptive', windowMs: this.p?.win ?? 6000, frac: 0.35, pct: 0, ...opt };
    this.reset();
  }
  reset() { this.phase = 'start'; this.angle = null; this.side = null; this.reps = 0; this.lastRep = -1e9; this.armed = false; this.active = false; this.moving = false; this.hist = []; }
  // The raw value this exercise watches (a joint angle, or a height for 'rise'/'y' metrics),
  // combined over both sides. Returns { a, side } or { warn }.
  measure(lm, wl) {
    const p = this.p; if (!p.joint || !lm) return {};
    const j = p.joint, sideVis = s => Math.min(...j.map(k => vis(lm[L[k][s]])));
    const v0 = sideVis(0), v1 = sideVis(1);
    // keep the current side unless the other one is clearly better (stops flip-flopping)
    if (this.side == null || sideVis(1 - this.side) > sideVis(this.side) + 0.15) this.side = v0 >= v1 ? 0 : 1;
    const s = this.side;
    if (sideVis(s) < 0.5) {
      const miss = j.find(k => vis(lm[L[k][s]]) < 0.5);
      return { warn: `Move so your ${PART[miss] || 'body'} are in view.` };
    }
    const w3 = this.opt.use3d && wl, src = w3 ? wl : lm;
    const angOf = side => ang3(...j.map(k => src[L[k][side]]), !!w3);
    // 'rise' metric: how far the shoulders sit above the wrists, in torso lengths (image space).
    // Used for push-ups, where the elbow angle is often hidden but the body drop is easy to see.
    const riseOf = side => { const sh = lm[L.sh[side]], wr = lm[L.wr[side]], hp = lm[L.hip[side]];
      return (wr.y - sh.y) / (Math.hypot(sh.x - hp.x, sh.y - hp.y) || 1) * 100; };
    // metric may also be a function (lm, src, side) => number (see exercises.js)
    // 'y' metric: height of the joint's middle point in the frame (percent of frame height, up = bigger).
    // Lets taught exercises follow whole-body moves (pull-ups, jumps, burpees) that no single angle shows.
    const yOf = side => (1 - lm[L[j[1]][side]].y) * 100;
    const valOf = typeof p.metric === 'function' ? side => p.metric(lm, src, side) : p.metric === 'rise' ? riseOf : p.metric === 'y' ? yOf : angOf;
    let a = valOf(s);
    const o = 1 - s, otherOk = sideVis(o) >= 0.5;
    if (otherOk) {
      const a2 = valOf(o);
      // lunges/curls: either side can be the working one → most-bent joint wins
      // others: both sides move together → average for less noise
      if (!p.both) a = p.dir === 'down' ? Math.min(a, a2) : Math.max(a, a2);
      else a = (a + a2) / 2;
    }
    return { a, side: s };
  }
  // lm: image landmarks (for visibility), wl: world landmarks (3D, metres) or undefined, t: ms
  // returns { rep, angle, phase, warn, joint } — joint is the image landmark at the vertex, for drawing
  update(lm, wl, t) {
    const p = this.p; if (!p.joint || !lm) return { rep: false };
    const m = this.measure(lm, wl);
    if (m.warn) return { rep: false, warn: m.warn };
    const r = this.step(m.a, t);
    return { ...r, joint: lm[L[p.joint[1]][m.side]] };
  }
  // The counting core: feed one value of the watched signal (an angle, a height, or the weight
  // tracker's position) at time t. Returns { rep, angle, phase }.
  step(a, t) {
    const p = this.p;
    this.angle = this.angle == null ? a : this.angle * (1 - this.opt.alpha) + a * this.opt.alpha;
    const A = this.angle, down = p.dir === 'down';
    let inEnd, inStart;
    if (this.opt.mode === 'fixed') {
      inEnd = down ? A <= p.end : A >= p.end;
      inStart = down ? A >= p.start : A <= p.start;
      if (!this.armed) { if (inStart) this.armed = true; return { rep: false, angle: A, phase: this.phase }; }
      this.active = true;
    } else {
      // Adaptive: learn this person's range of motion from the last few seconds, then
      // count a rep when they go most of the way to the end of that range and back.
      this.hist.push([t, A]);
      while (this.hist.length && this.hist[0][0] < t - this.opt.windowMs) this.hist.shift();
      let lo, hi;
      if (this.opt.pct > 0) { // robust range: ignore the most extreme samples (pose glitches)
        const v = this.hist.map(h => h[1]).sort((a, b) => a - b), k = Math.floor(this.opt.pct * (v.length - 1));
        lo = v[k]; hi = v[v.length - 1 - k];
      } else { lo = Infinity; hi = -Infinity; for (const [, x] of this.hist) { if (x < lo) lo = x; if (x > hi) hi = x; } }
      const amp = hi - lo, f = p.frac ?? this.opt.frac;
      // Still moving? (range over the last 2 s) Lets the app tell a slow or missed rep from a
      // finished set: only stopping, not a gap between counted reps, should end a set.
      let mlo = Infinity, mhi = -Infinity;
      for (let i = this.hist.length - 1; i >= 0 && this.hist[i][0] >= t - 2000; i--) { const x = this.hist[i][1]; if (x < mlo) mlo = x; if (x > mhi) mhi = x; }
      this.moving = mhi - mlo >= 0.4 * p.amp;
      this.armed = amp >= p.amp;
      // the movement must actually get deep/high enough (lim), and come back all the way to the
      // starting position (top), e.g. standing up straight between squats. Without top, the small
      // shifts of someone sitting down (knees already bent) can look like shallow reps.
      const reached = (p.lim == null || (down ? lo <= p.lim : hi >= p.lim)) && (p.top == null || (down ? hi >= p.top : lo <= p.top));
      this.active = this.armed && reached; // moving like reps of this exercise right now
      if (!this.active) { inEnd = false; inStart = this.phase === 'end' ? false : true; }
      else {
        inEnd = down ? A <= lo + f * amp : A >= hi - f * amp;
        inStart = down ? A >= hi - f * amp : A <= lo + f * amp;
      }
    }
    let rep = false;
    if (this.phase === 'start' && inEnd) this.phase = 'end';
    else if (this.phase === 'end' && inStart) {
      this.phase = 'start';
      if (t - this.lastRep >= this.opt.minRepMs) { rep = true; this.reps++; this.lastRep = t; }
    }
    return { rep, angle: A, phase: this.phase };
  }
}
