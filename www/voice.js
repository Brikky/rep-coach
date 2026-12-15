// Natural spoken coaching from pre-recorded clips (made with Kokoro neural TTS by tools/voice/generate.py).
// Clips live in voice/<voice>/<key>.mp3 and are stitched together here, so it works offline with no service.
// say() takes a list of parts: '@key' plays a clip, any other string is read by the fallback (device) voice.
let ctx = null, voice = 'heart', man = null, fallback = null, fallbackStop = null;
let token = 0, playing = null;
const cache = new Map(); // key -> Promise<AudioBuffer>
const GAP = 0.14;        // seconds between stitched clips

const ready = fetch('voice/manifest.json').then(r => r.json()).then(m => (man = m)).catch(() => null);
export const voices = () => man?.voices || {};
export const has = k => !!man?.phrases?.[k];
export const textOf = p => p.startsWith('@') ? (man?.phrases?.[p.slice(1)] || '') : p;

export function setup({ audioContext, speakText, stopText }) {
  if (audioContext) ctx = audioContext;
  if (speakText) fallback = speakText;
  if (stopText) fallbackStop = stopText;
}
export function setVoice(v) {
  if (v !== voice) cache.clear();
  voice = v;
}
export const usingClips = () => voice !== 'device' && !!man && !!ctx;

function load(key) {
  const id = voice + '/' + key;
  if (!cache.has(id)) {
    const p = fetch(`voice/${id}.mp3`).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer() })
      .then(b => new Promise((res, rej) => ctx.decodeAudioData(b, res, rej)));
    p.catch(() => cache.delete(id));
    cache.set(id, p);
    if (cache.size > 200) cache.delete(cache.keys().next().value);
  }
  return cache.get(id);
}
// Decode clips ahead of time so rep counts play the instant a rep lands.
export async function prefetch(keys) {
  await ready;
  if (!usingClips()) return;
  for (const k of keys) if (has(k)) load(k).catch(() => {});
}

export function stop() {
  token++;
  try { playing?.stop() } catch {}
  playing = null;
  fallbackStop?.();
}

function play(buf, t) {
  return new Promise(res => {
    if (t !== token) return res();
    const s = ctx.createBufferSource();
    s.buffer = buf; s.connect(ctx.destination);
    s.onended = () => { if (playing === s) playing = null; res() };
    playing = s; s.start();
  });
}
const wait = ms => new Promise(r => setTimeout(r, ms));

export async function say(parts, interrupt = true) {
  if (typeof parts === 'string') parts = [parts];
  parts = parts.filter(Boolean);
  if (interrupt) stop();
  const t = token;
  await ready;
  if (!usingClips()) {               // device voice: read the whole line in one go
    return fallback?.(parts.map(textOf).join(' '), interrupt);
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  // start all decodes now so they overlap with playback of earlier parts
  const jobs = parts.map(p => p.startsWith('@') && has(p.slice(1)) ? load(p.slice(1)).catch(() => null) : null);
  for (let i = 0; i < parts.length; i++) {
    if (t !== token) return;
    const buf = jobs[i] && await jobs[i];
    if (t !== token) return;
    if (buf) await play(buf, t);
    else { const txt = textOf(parts[i]); if (txt) await fallback?.(txt, false) }
    if (i < parts.length - 1) await wait(GAP * 1000);
  }
}

// Web only: pull the chosen voice into the offline cache in the background (the installed app has it built in).
export async function warmOffline(isNative) {
  await ready;
  if (isNative || !usingClips() || !navigator.serviceWorker?.controller) return;
  const v = voice, keys = Object.keys(man.phrases);
  for (let i = 0; i < keys.length && v === voice; i += 6)
    await Promise.all(keys.slice(i, i + 6).map(k => fetch(`voice/${v}/${k}.mp3`).catch(() => {})));
}
