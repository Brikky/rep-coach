// Weight tracking: follows the barbell, dumbbell or machine handle as it moves, without any
// extra model. Each frame is shrunk to about 160×120 grey pixels and cut into small squares;
// for every square we find how far its picture moved since the last frame (block matching).
// The squares that swing up and down the most over the last few seconds are the weight (and the
// hands holding it). Their up-and-down position is a clean signal to count reps from, and it keeps
// working when body tracking loses the person, picks the wrong person (a spotter), or can't see
// the elbows (bench press filmed from the head or feet).
//
// Measured on RepCount test videos (tools/weight-eval.mjs), sets counted within one rep, body tracking
// alone → body and weight together: bench press 9 → 14 of 18, front raises 13 → 16 of 18, squats 14 → 16 of 18.

const AREA = 160 * 120;  // pixels analysed per frame
const CELL = 12;         // square size, px
const R = 4;             // largest move searched per frame, px
const LEAK = 0.85;       // position decay per 1/12 s, so slow drift and camera creep fade out
const WIN = 3000;        // ms of history used to pick the moving squares
const TOP = 3;           // squares averaged into the signal
const NEAR = 0.25, FAR = 0.3; // squares this far (frame widths) from the hands count this much

export class WeightTracker {
  // axis: 'y' (up and down, most lifts) or 'x' (side to side)
  constructor(opt = {}) { this.axis = opt.axis || 'y'; this.reset(); }
  reset() { this.prev = null; this.pos = null; this.hist = []; this.lastT = null; this.box = null; this.value = null; this.warm = false; }

  // Size of the grey frame to give update() for a video of vw×vh.
  static size(vw, vh) { const s = Math.sqrt(AREA / (vw * vh)); return [Math.round(vw * s), Math.round(vh * s)]; }
  // RGBA ImageData → grey bytes
  static grey(img) {
    const d = img.data, g = new Uint8Array(img.width * img.height);
    for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
    return g;
  }

  // g: grey frame (w×h bytes), t: ms, hands: optional [{x, y}] in 0..1 (wrists from body tracking).
  // Returns { value, box } — value: the weight's position (px, up = bigger) or null while warming up;
  // box: where the weight is, {x, y, w, h} in 0..1.
  update(g, w, h, t, hands) {
    const nx = Math.floor((w - 2 * R) / CELL), ny = Math.floor((h - 2 * R) / CELL), n = nx * ny;
    if (!this.prev || this.prev.length !== g.length || this.nx !== nx || t - this.lastT > 1000) {
      this.reset(); this.prev = g; this.nx = nx; this.ny = ny; this.pos = new Float32Array(n); this.lastT = t;
      return { value: null };
    }
    const a = g, b = this.prev, ax = this.axis === 'x';
    // block matching: best (dx, dy) per square, small moves preferred on ties
    const best = new Float64Array(n).fill(Infinity), d = new Float32Array(n);
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const pen = (Math.abs(dx) + Math.abs(dy)) * CELL * CELL * 0.5;
      for (let cy = 0; cy < ny; cy++) for (let cx = 0; cx < nx; cx++) {
        let sad = pen;
        const y0 = R + cy * CELL, x0 = R + cx * CELL;
        for (let y = y0; y < y0 + CELL; y++) {
          const ra = y * w, rb = (y - dy) * w - dx;
          for (let x = x0; x < x0 + CELL; x++) sad += Math.abs(a[ra + x] - b[rb + x]);
        }
        const k = cy * nx + cx;
        if (sad < best[k]) { best[k] = sad; d[k] = ax ? dx : dy; }
      }
    }
    // take out whole-frame motion (a hand-held or wobbling phone)
    const med = Float32Array.from(d).sort()[n >> 1];
    const leak = Math.pow(LEAK, (t - this.lastT) / 83.3);
    for (let k = 0; k < n; k++) this.pos[k] = this.pos[k] * leak + d[k] - med;
    this.prev = g; this.lastT = t;
    this.hist.push([t, Float32Array.from(this.pos)]);
    while (this.hist[0][0] < t - WIN) this.hist.shift();

    // how much each square has moved lately, favouring squares near the hands
    const sd = new Float32Array(n), m = this.hist.length;
    for (let k = 0; k < n; k++) {
      let s = 0, s2 = 0;
      for (const [, p] of this.hist) { s += p[k]; s2 += p[k] * p[k]; }
      sd[k] = Math.sqrt(Math.max(0, s2 / m - (s / m) ** 2));
    }
    if (hands?.length) for (let k = 0; k < n; k++) {
      const x = (k % nx + 0.5) / nx, y = (Math.floor(k / nx) + 0.5) / ny;
      const near = hands.some(p => Math.hypot(x - p.x, (y - p.y) * h / w) < NEAR);
      if (!near) sd[k] *= FAR;
    }
    const top = [...sd.keys()].sort((i, j) => sd[j] - sd[i]).slice(0, TOP);
    // squares on the same weight move together; line up any that read the other way round
    const ref = top[0];
    let v = 0, x0 = 1, y0 = 1, x1 = 0, y1 = 0;
    for (const k of top) {
      let c = 0; for (const [, p] of this.hist) c += p[k] * p[ref];
      v += (c >= 0 ? 1 : -1) * this.pos[k];
      const cx = k % nx, cy = Math.floor(k / nx);
      x0 = Math.min(x0, (R + cx * CELL) / w); y0 = Math.min(y0, (R + cy * CELL) / h);
      x1 = Math.max(x1, (R + (cx + 1) * CELL) / w); y1 = Math.max(y1, (R + (cy + 1) * CELL) / h);
    }
    this.value = (ax ? 1 : -1) * v / top.length; // image y grows downwards; report up = bigger
    this.box = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    // give it half a second to see what moves before reporting (camera settling, autofocus)
    if (t - this.hist[0][0] < 500 && !this.warm) return { value: null };
    this.warm = true;
    return { value: this.value, box: this.box };
  }
}

// Counting numbers for the weight signal (see RepCounter). dir: which way the weight goes first
// from where the set starts (an exercise's `weight` field); amp: smallest swing, px, before reps count.
export const weightSpec = dir => ({ joint: ['weight'], dir, amp: 1.5, lim: null, frac: 0.3, both: true });

// Reps to show when both body tracking and the weight are counting: trust the weight, unless
// body tracking is clearly ahead (the weight hidden or not moving in view).
export const combineReps = (body, weight) => body >= weight + 2 ? body : weight;

// For exercises with a clear starting posture the body tracker can check (spec.top: standing up
// between squats), only take a rep from the weight when body tracking can't judge (person out of
// view, joints hidden) or agrees the body is moving like reps. Otherwise small moves of someone
// sitting or standing still (hands on knees, shifting in a chair, a phone in hand) count as reps.
// Lifts without one (bench press, raises) keep trusting the weight: there the weight often moves
// while the body tracker sees little.
export const weightRepOk = (spec, bodySeen, bodyActive) => spec?.top == null || !bodySeen || bodyActive;
