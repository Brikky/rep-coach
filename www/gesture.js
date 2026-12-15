// Hand signal: hold up an open hand (or a thumbs up) to the camera for 3 seconds to move on:
// finish the set during a set, or start the next set during a rest or the get-ready countdown.
//
// Hands are small from where a propped-up phone sees you (2–4 m away a hand is ~20–40 px tall in
// a 640x480 frame), too small for MediaPipe's hand detector on the whole frame. So the pose tracker
// that already runs for rep counting finds the hand (wrist and knuckle landmarks), and only a square
// around it is cut out, enlarged and given to MediaPipe's Gesture Recognizer. On HaGRID gesture
// photos scaled to 3–4 m this kept open palms and thumbs ups readable where the whole frame failed.
//
// To keep it cheap and avoid false alarms mid-exercise, the recognizer only runs (at most 4 times a
// second) while a hand is held up and still with the body upright, and the gesture must be
// held for HOLD_MS. Push-ups, planks and bench press (body not upright), jumping jacks and raises
// (hands moving) and lifts (hands closed round a weight) don't get through.
import { L } from './counter.js';

export const HOLD_MS = 3000;
const CHECK_MS = 250;     // run the recognizer at most this often
const GAP_MS = 900;       // a hold survives this long without a positive read (blur, a missed frame)
const STILL = 0.35;       // hand may drift this many shoulder-widths over STILL_MS and still count as held
const STILL_MS = 500;
const MIN_SCORE = 0.5;
export const GESTURES = ['Open_Palm', 'Thumb_Up'];

const vis = p => p?.visibility ?? 0;

export class HandSignal {
  // recognize(canvas) -> MediaPipe GestureRecognizer result (IMAGE mode)
  constructor(recognize, opt = {}) {
    this.recognize = recognize; this.opt = { holdMs: HOLD_MS, ...opt };
    this.crop = opt.canvas || (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(192, 192) : document.createElement('canvas'));
    this.crop.width = this.crop.height = 192; this.cx = this.crop.getContext('2d', { willReadFrequently: false });
    this.reset();
  }
  reset() { this.trail = [[], []]; this.since = 0; this.lastHit = 0; this.lastCheck = -1e9; this.turn = 0; this.armed = true; this.last = null; }

  // Which hands could be signalling: visible, held up and still, body upright.
  candidates(lm, W, H, now) {
    const sh = L.sh.map(i => lm[i]), hp = L.hip.map(i => lm[i]);
    if (vis(sh[0]) < 0.5 && vis(sh[1]) < 0.5) { this.trail = [[], []]; return []; }
    const shY = (sh[0].y + sh[1].y) / 2, sw = Math.hypot((sh[0].x - sh[1].x) * W, (sh[0].y - sh[1].y) * H) || 1;
    const hipsSeen = vis(hp[0]) >= 0.5 || vis(hp[1]) >= 0.5;
    const hipY = hipsSeen ? (vis(hp[0]) >= vis(hp[1]) ? hp[0] : hp[1]).y : shY + 2.2 * sw / H;
    // upright: hips clearly below the shoulders (torso within ~45° of vertical)
    if (hipsSeen) {
      const hx = ((hp[0].x + hp[1].x) / 2 - (sh[0].x + sh[1].x) / 2) * W, hy = ((hp[0].y + hp[1].y) / 2 - shY) * H;
      if (hy < Math.abs(hx)) { this.trail = [[], []]; return []; }
    }
    const out = [];
    for (const s of [0, 1]) {
      const w = lm[L.wr[s]], e = lm[L.el[s]], k = lm[19 + s]; // wrist, elbow, index knuckle
      const t = this.trail[s];
      // a signalling hand is held up: wrist level with or above the elbow, and in the top half of the torso or higher
      // (hands hanging by your sides, resting on your hips or holding a bar at your waist don't count)
      if (vis(w) < 0.5 || w.y > shY + 0.5 * (hipY - shY) || (vis(e) >= 0.5 && (w.y - e.y) * H > 0.25 * sw)) { t.length = 0; continue; }
      const x = (w.x + k.x) / 2 * W, y = (w.y + k.y) / 2 * H;
      t.push([now, x, y]); while (t.length && t[0][0] < now - STILL_MS) t.shift();
      if (now - (t[0]?.[0] ?? now) < STILL_MS * 0.6) continue; // not watched long enough yet
      let still = true; for (const [, a, b] of t) if (Math.hypot(a - x, b - y) > STILL * sw) { still = false; break; }
      // centre the crop a little past the knuckles so raised fingers or a thumb fit in
      if (still) out.push({ side: s, x: x + (k.x - w.x) * W * 0.6, y: y + (k.y - w.y) * H * 0.6, size: Math.max(48, 1.3 * sw) });
    }
    return out;
  }

  // Call once per analysed frame. lm: pose image landmarks (or undefined), src: the video frame.
  // Returns { progress (0..1 while a signal is held), fired (true once when the hold completes), hand }.
  update(lm, src, now) {
    const W = src.videoWidth || src.width, H = src.videoHeight || src.height;
    const c = lm ? this.candidates(lm, W, H, now) : [];
    if (c.length && now - this.lastCheck >= CHECK_MS) {
      this.lastCheck = now;
      const h = c[this.turn++ % c.length];
      this.cx.fillStyle = '#808080'; this.cx.fillRect(0, 0, 192, 192); // parts of the square off the frame stay grey
      this.cx.drawImage(src, h.x - h.size / 2, h.y - h.size / 2, h.size, h.size, 0, 0, 192, 192);
      let g = null; try { g = this.recognize(this.crop)?.gestures?.[0]?.[0]; } catch { }
      this.last = g ? { name: g.categoryName, score: g.score } : null;
      if (g && GESTURES.includes(g.categoryName) && g.score >= MIN_SCORE) {
        if (!this.since || now - this.lastHit > GAP_MS) this.since = now;
        this.lastHit = now; this.hand = h;
      }
    }
    if (this.since && now - this.lastHit > GAP_MS) { this.since = 0; this.armed = true; }
    if (!this.since) return { progress: 0, fired: false };
    const progress = Math.min(1, (now - this.since) / this.opt.holdMs);
    if (progress >= 1 && this.armed) { this.armed = false; return { progress, fired: true, hand: this.hand }; }
    // after firing, the hand has to come down before it can fire again
    return { progress: this.armed ? progress : 0, fired: false, hand: this.hand };
  }
}
