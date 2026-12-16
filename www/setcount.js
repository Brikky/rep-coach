// Counting one set: body tracking and (for lifts) the weight, combined, plus the start gate.
// Shared by the app (index.html) and the test rig (tools/start-eval.mjs), so both count the same way.
//
// Start gate: a set often begins before you're ready. You walk back from the phone, pick up the
// weights, unrack the bar, sit down on the bench. Those moves can look like reps. So a set starts
// "getting set": nothing is counted until you've held still for a moment (in your start position),
// and only then does counting begin, from zero. If you go straight into reps without stopping,
// a few steady reps in a row open the gate too, and they count.
import { RepCounter, L } from './counter.js';
import { offFrame } from './camera.js';
import { WeightTracker, weightSpec, combineReps, weightRepOk } from './weights.js';

const STILL_MS = 600;    // hold still this long to start counting
const STILL = 0.2;       // joints may drift this far (torso lengths) and still count as still
const STILL_W = 1.5;     // with no body in view: the weight may drift this far (px of the small frame)
const STEADY = 3;        // or: this many reps in a row at an even pace
const EVEN = 2.2;        // longest gap between those reps at most this times the shortest
const REL_AMP = 0.25;    // weight swing needed, in body sizes (see bodySize)
// Your size in the small frame's pixels: shoulder width, or 0.6 torso lengths when side-on.
function bodySize(lm, w, h) {
  const [a, b] = L.sh.map(i => lm[i]), [c, d] = L.hip.map(i => lm[i]);
  if (vis(a) < 0.5 || vis(b) < 0.5) return null;
  const sw = Math.hypot((a.x - b.x) * w, (a.y - b.y) * h);
  const tl = vis(c) >= 0.5 || vis(d) >= 0.5 ? Math.hypot(((a.x + b.x) - (c.x + d.x)) / 2 * w, ((a.y + b.y) - (c.y + d.y)) / 2 * h) : 0;
  return Math.max(sw, 0.6 * tl);
}
// Is the watched joint on the starting side of the movement (arms down before a curl, standing before a squat)?
function inStart(spec, a) {
  if (a == null || spec.start == null || spec.end == null || spec.metric) return true;
  const mid = (spec.start + spec.end) / 2;
  return spec.dir === 'down' ? a >= mid : a <= mid;
}
const JOINTS = [L.sh, L.el, L.wr, L.hip, L.kn].flat();
const vis = p => p?.visibility ?? 0;

export class StartGate {
  constructor(opt = {}) { this.opt = { stillMs: STILL_MS, still: STILL, steady: STEADY, even: EVEN, ...opt }; this.reset(); }
  reset() { this.open = false; this.hist = []; this.reps = []; this.how = null; }
  // A frame's pose as joint positions in torso lengths (or null if the body isn't clear enough).
  static pose(lm) {
    if (!lm) return null;
    const sh = L.sh.map(i => lm[i]), hp = L.hip.map(i => lm[i]);
    const s = sh.find(p => vis(p) >= 0.5), h = hp.find(p => vis(p) >= 0.5);
    if (!s || !h) return null;
    const torso = Math.hypot(s.x - h.x, s.y - h.y);
    if (torso < 0.03) return null;
    return JOINTS.map(i => vis(lm[i]) >= 0.5 ? [lm[i].x / torso, lm[i].y / torso] : null);
  }
  // Call every frame while the gate is shut. pose: StartGate.pose(lm); wv: the weight's position or null.
  // Returns 'still' when the person has held still long enough, else null.
  still(pose, wv, t, inStart = true) {
    this.hist.push([t, pose, wv]);
    if (!inStart) return null;
    while (this.hist.length && this.hist[0][0] < t - this.opt.stillMs) this.hist.shift();
    if (t - this.hist[0][0] < this.opt.stillMs * 0.85) return null; // not watched long enough yet
    const h = this.hist;
    if (h.every(f => f[1])) { // body in view the whole time: every visible joint stays put
      for (let j = 0; j < JOINTS.length; j++) {
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, n = 0;
        for (const [, p] of h) { const q = p[j]; if (!q) continue; n++; x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
        if (n && (x1 - x0 > this.opt.still || y1 - y0 > this.opt.still)) return null;
      }
      return 'still';
    }
    if (h.every(f => f[2] != null)) { // no clear body (bench from the head end): the weight stays put
      let lo = Infinity, hi = -Infinity; for (const f of h) { lo = Math.min(lo, f[2]); hi = Math.max(hi, f[2]); }
      return hi - lo <= STILL_W ? 'still' : null;
    }
    return null;
  }
  // A rep counted while the gate is shut. Once the last few came at an even pace, returns how many of
  // the reps so far belong to that run (earlier reps at the same pace included, setup moves left out).
  rep(t) {
    const r = this.reps; r.push(t);
    const { steady, even } = this.opt;
    if (r.length < steady) return 0;
    const g = r.slice(-steady).map((x, i, a) => i ? x - a[i - 1] : 0).slice(1);
    let lo = Math.min(...g), hi = Math.max(...g);
    if (hi > even * lo) return 0;
    let n = steady;
    for (let i = r.length - steady; i > 0; i--, n++) {
      const d = r[i] - r[i - 1]; lo = Math.min(lo, d); hi = Math.max(hi, d);
      if (hi > even * lo) break;
    }
    return n;
  }
}

export class SetCount {
  // type: exercise id; spec: its definition (LIB entry, maybe personally tuned); opt.gate: false to count from the first frame
  constructor(type, spec, opt = {}) {
    this.type = type; this.spec = spec; this.opt = { gate: true, ...opt };
    this.body = new RepCounter(type, { spec });
    this.wt = spec.weight ? new WeightTracker() : null;
    this.wc = spec.weight ? new RepCounter(type, { spec: weightSpec(spec.weight) }) : null;
    this.gate = new StartGate(this.opt.gateOpt);
    if (!this.opt.gate) { this.gate.open = true; this.gate.how = 'off'; }
    this.bReps = this.wReps = 0; this.reps = this.off = 0;
  }
  get counting() { return this.gate.open; }
  // Start counting now, from zero (the hand signal, or a tap).
  go(how = 'tap') { if (this.gate.open) return; this.gate.open = true; this.gate.how = how; this.restart(); }
  restart() { this.body.reset(); this.wc?.reset(); this.bReps = this.wReps = 0; this.reps = this.off = 0; }
  // One analysed frame. lm/wl: pose image/world landmarks (or undefined); g: grey small frame (w×h) for the
  // weight tracker, or null; t: ms. Returns { add (new reps to show), r (body result), w (weight result),
  // opened ('still' | 'steady' when counting just started) }.
  frame(lm, wl, g, w, h, t) {
    let wr = null, wv = null;
    if (this.wt && g) {
      const hands = lm ? [L.wr[0], L.wr[1]].filter(k => vis(lm[k]) > 0.5).map(k => lm[k]) : [];
      const tr = this.wt.update(g, w, h, t, hands);
      if (tr.value != null) { wv = tr.value; const s = this.wc.step(tr.value, t); if (this.wc.armed) wr = { ...s, armed: true, box: tr.box }; }
    }
    // the weight must swing by a good part of your size before its moves count (holding still isn't a rep)
    const sc = lm && bodySize(lm, w, h);
    if (sc) this.size = sc;
    if (this.wc && this.size && this.opt.relAmp !== false) this.wc.p.amp = Math.max(1.5, (this.opt.relAmp ?? REL_AMP) * this.size);
    const r = lm && this.spec.joint ? this.body.update(lm, wl, t) : null;
    // joints past the edge of the picture are guesses: don't count from them (close-ups, half a body in view)
    const seen = !!r && !r.warn && (this.opt.offFrame === false || !offFrame(this.type, lm));
    const agree = this.opt.agree ?? 'top';
    const okW = agree === 'top' ? weightRepOk(this.spec, seen, this.body.active) : agree === 'all' || (agree === 'nobench' && this.type !== 'bench') ? !seen || this.body.active : true;
    if (wr?.rep && okW) this.wReps++;
    if (seen && r.rep) this.bReps++;
    const want = (this.spec.weight ? combineReps(this.bReps, this.wReps) : this.bReps) - this.off;
    let add = 0, opened = null;
    if (want > this.reps) { add = want - this.reps; this.reps = want; }
    if (!this.gate.open) {
      let run = 0;
      for (let i = 0; i < add; i++) run = this.gate.rep(t) || run;
      if (run) opened = 'steady'; else opened = this.gate.still(StartGate.pose(lm), wv, t, this.opt.startPos === false || inStart(this.spec, seen ? r.angle : null));
      if (opened === 'still') { this.gate.open = true; this.gate.how = 'still'; this.restart(); add = 0; }
      else if (opened === 'steady') { this.gate.open = true; this.gate.how = 'steady'; this.off = this.reps - run; this.reps = add = run; }
      else add = 0;
    }
    return { add, r, w: wr, opened };
  }
}
