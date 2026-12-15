// Where to put the camera for each exercise, and a live check that the camera can see the movement.
//
// Rep counting watches a joint bend. It works best when the joint bends across the picture (camera at
// your side for curls, squats, bench press) and worst when it bends towards the lens (bench press
// filmed from your feet). So each exercise has a best view, shown as a small diagram before and
// during the set, and the live check warns when you're facing the wrong way.
//
// The check uses which way your shoulders point in 3D: MediaPipe's world landmarks put z along the
// camera's line of sight, so the shoulder line's angle out of the picture plane is ~0° when you face
// the camera (or lie with your feet towards it) and ~90° when you're side-on. On 73 RepCount clips this
// was 1–20° for every jumping-jack clip and 60–85° for clearly side-on push-ups and sit-ups.
import { LIB, L } from './counter.js';

// view: 'side' = camera beside you, 'front' = you face the camera, 'any' = either works
// level: where the camera sits: 'floor', 'bench' (bench or seat height) or 'waist'
// pose: the body position drawn in the diagram: 'stand', 'sit' or 'lie'
const C = (view, level = 'waist', pose = level === 'waist' ? 'stand' : 'lie') => ({ view, level, pose });
export const CAM = {
  bench: C('side', 'bench'), incdbpress: C('side', 'bench'), dbbench: C('side', 'bench'), cgbench: C('side', 'bench'),
  incbench: C('side', 'bench'), skull: C('side', 'bench'), hipthrust: C('side', 'bench'), legcurl: C('side', 'bench'),
  seatlegcurl: C('side', 'bench', 'sit'), legext: C('side', 'bench', 'sit'), legpress: C('side', 'bench', 'sit'),
  machinepress: C('side', 'bench', 'sit'), cablerow: C('side', 'bench', 'sit'), preacher: C('side', 'bench', 'sit'),
  pushup: C('side', 'floor'), situp: C('side', 'floor'), crunch: C('side', 'floor'), bridge: C('side', 'floor'),
  legraise: C('side', 'floor'), climber: C('side', 'floor'),
  squat: C('any'), frontsquat: C('any'), goblet: C('any'), jumpsquat: C('any'), raise: C('any'), highknees: C('any'),
  pulldown: C('any', 'bench', 'sit'), pullup: C('any'), chinup: C('any'),
  press: C('front'), dbpress: C('front'), jack: C('front'), lateral: C('front'), cablefly: C('front'), pecdeck: C('front', 'bench', 'sit'),
  abduction: C('front', 'bench', 'sit'), uprow: C('front'),
};
// Anything not listed (the rest of the standing exercises, taught exercises) falls back on its tip.
export function camFor(type) {
  if (CAM[type]) return CAM[type];
  const e = LIB[type];
  if (!e?.joint || e.custom) return null; // tap-to-count, or taught (it learned your own camera position)
  const t = e.tip || '';
  const side = /side-on|beside|at your side/i.test(t), front = /face the camera/i.test(t);
  return C(side && front ? 'any' : front ? 'front' : side ? 'side' : 'any', /floor/i.test(t) ? 'floor' : /bench/i.test(t) ? 'bench' : 'waist');
}

const WHERE = { side: 'Camera at your side', front: 'Camera in front of you', any: 'Camera in front of you or at your side' };
const LEVEL = { floor: 'on the floor', bench: 'at bench height', waist: 'at waist height' };
export const camLabel = c => c ? `${WHERE[c.view]}, ${LEVEL[c.level]}` : '';

// A small side-view sketch: the phone on the left at the right height, the person on the right,
// drawn side-on or facing. Uses currentColor so it follows the theme.
export function camSvg(c) {
  if (!c) return '';
  const floor = 62, phoneY = { floor: floor - 11, bench: 38, waist: 26 }[c.level];
  const phone = `<rect x="8" y="${phoneY}" width="7" height="11" rx="1.6" class="ph"/><circle cx="15" cy="${phoneY + 3.5}" r="1.3" class="lens"/>`
    + (c.level === 'floor' ? '' : `<path d="M11.5 ${phoneY + 11}V${floor}M7 ${floor}l4.5-5 4.5 5" class="stand"/>`);
  const side = c.view !== 'front';
  let body;
  if (c.pose === 'lie') {
    const y = c.level === 'bench' ? 40 : floor - 4;
    const bench = c.level === 'bench' ? `<path d="M46 ${y + 4}h44M52 ${y + 4}V${floor}M84 ${y + 4}V${floor}" class="prop"/>` : '';
    body = side // lying, seen from the side: a long figure along the floor or bench
      ? `${bench}<circle cx="94" cy="${y - 3}" r="4.2"/><path d="M89 ${y}H62l-10 0M62 ${y}l-8-8 -6 8M86 ${y}l-4-12 4-10"/>`
      : `${bench}<circle cx="70" cy="${y - 9}" r="4.2"/><path d="M62 ${y - 1}h16M70 ${y - 4}v4"/>`; // feet towards the camera (not used as a best view)
  } else if (c.pose === 'sit') { // on a seat at bench height
    const seat = `<path d="M64 46h20M66 46V${floor}M82 46V${floor}" class="prop"/>`;
    body = side
      ? `${seat}<circle cx="74" cy="19" r="5"/><path d="M74 24v18h16v20M74 28l8 6 6-3"/>`
      : `${seat}<circle cx="74" cy="19" r="5"/><path d="M74 24v18M74 28l-9 9M74 28l9 9M74 42l-5 3v17M74 42l5 3v17"/>`;
  } else if (side) { // standing, profile facing the camera's right
    body = `<circle cx="78" cy="12" r="5"/><path d="M78 17v19M78 21l6 7 6-4M78 36l4 12-2 14M78 36l-4 12 1 14M80 62h4M75 62h4"/>`;
  } else { // standing, facing the camera
    body = `<circle cx="78" cy="12" r="5"/><path d="M78 17v19M78 21l-9 10M78 21l9 10M78 36l-5 26M78 36l5 26"/>`;
  }
  const tgt = c.pose === 'lie' ? [66, c.level === 'bench' ? 38 : floor - 6] : c.pose === 'sit' ? [66, 36] : [70, 30];
  const sight = `<path d="M17 ${phoneY + 3.5}L${tgt[0]} ${tgt[1]}" class="sight"/>`;
  return `<svg class="camsvg" viewBox="0 0 110 66" role="img" aria-label="${camLabel(c)}"><path d="M2 ${floor}h106" class="floor"/>${sight}${phone}<g class="fig">${body}</g></svg>`;
}

// Live check. Feed it every analysed frame; it returns null when all is well (or it can't tell yet),
// otherwise the fix to show. Hysteresis + a 1.5 s median keep it from flickering.
const SIDE_BAD = 30, SIDE_OK = 38, FRONT_BAD = 55, FRONT_OK = 45, WIN_MS = 1500, MIN_N = 6;
export const VIEW_MSG = { side: 'Turn side-on to the camera.', sideLie: 'Move the camera to your side.', front: 'Face the camera.' };
export function shoulderYaw(wl, lm) {
  // shoulders, or hips if the shoulders are hidden; both sides are always estimated in 3D
  const vis = i => lm?.[i]?.visibility ?? 1;
  const [a, b] = Math.min(vis(11), vis(12)) >= 0.2 || Math.min(vis(23), vis(24)) < 0.2 ? [wl[11], wl[12]] : [wl[23], wl[24]];
  if (!a || !b) return null;
  return Math.atan2(Math.abs(a.z - b.z), Math.hypot(a.x - b.x, a.y - b.y)) * 180 / Math.PI;
}
export class ViewCheck {
  constructor(type) { this.type = type; this.cam = camFor(type); this.hist = []; this.bad = false; }
  update(lm, wl, t) {
    const c = this.cam;
    if (!c || c.view === 'any' || !wl) return null;
    const y = shoulderYaw(wl, lm);
    if (y == null) return null;
    this.hist.push([t, y]);
    while (this.hist[0][0] < t - WIN_MS) this.hist.shift();
    if (this.hist.length < MIN_N) return this.bad ? this.msg() : null;
    const v = this.hist.map(h => h[1]).sort((p, q) => p - q), m = v[v.length >> 1];
    this.yaw = m;
    if (c.view === 'side') this.bad = this.bad ? m < SIDE_OK : m < SIDE_BAD;
    else this.bad = this.bad ? m > FRONT_OK : m > FRONT_BAD;
    return this.bad ? this.msg() : null;
  }
  msg() { return this.cam.view === 'front' ? VIEW_MSG.front : this.cam.pose !== 'stand' ? VIEW_MSG.sideLie : VIEW_MSG.side; }
  key() { return this.cam.view === 'front' ? 'cam-front' : this.cam.pose !== 'stand' ? 'cam-sidelie' : 'cam-side'; }
}

// Are the joints this exercise counts from inside the picture? MediaPipe still guesses landmarks
// that are off the edge, sometimes with high confidence, so the counter alone doesn't catch this.
const PART = { hip: 'hips', kn: 'knees', an: 'ankles', sh: 'shoulders', el: 'elbows', wr: 'wrists', ft: 'feet' };
export function offFrame(type, lm) {
  const j = LIB[type]?.joint;
  if (!j || !lm) return null;
  const out = i => { const p = lm[i]; return !p || p.x < -0.02 || p.x > 1.02 || p.y < -0.02 || p.y > 1.02; };
  for (const s of [0, 1]) if (!j.some(k => out(L[k][s]))) return null; // one whole side in view is enough
  const miss = j.find(k => out(L[k][0]) && out(L[k][1])) || j.find(k => out(L[k][0]) || out(L[k][1]));
  return PART[miss] ? `Move so your ${PART[miss]} are in view.` : 'Move so your whole body is in view.';
}
