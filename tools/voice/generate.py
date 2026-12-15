"""Pre-record Rep Coach's spoken coaching with Kokoro-82M (open-weight neural TTS, Apache 2.0).

Writes www/voice/<voice>/<key>.mp3 and www/voice/manifest.json. The app stitches these clips
together at run time (see www/voice.js), so speech is natural, works offline, needs no API key.

Setup:  python3 -m venv .venv && . .venv/bin/activate && pip install kokoro-onnx soundfile numpy
Model:  https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0
        (kokoro-v1.0.onnx and voices-v1.0.bin; pass their folder with --model-dir)
Run:    python tools/voice/generate.py --model-dir /path/to/models
Re-run it after adding an exercise to counter.js LIB; existing clips are kept unless --force.
"""
import argparse, json, os, re, subprocess, sys
import numpy as np, soundfile as sf

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'www', 'voice')
VOICES = {  # app id -> (kokoro voice, label shown in the app, speed)
    'heart':   ('af_heart',   'Natural, female', 1.05),
    'michael': ('am_michael', 'Natural, male',   1.05),
}

ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
TENS = 'x x twenty thirty forty fifty sixty seventy eighty ninety'.split()
def words(n):
    if n < 20: return ONES[n]
    if n < 100: return TENS[n // 10] + ('' if n % 10 == 0 else '-' + ONES[n % 10])
    if n < 1000:
        h, r = divmod(n, 100)
        return ONES[h] + ' hundred' + ('' if r == 0 else ' ' + words(r))
    raise ValueError(n)
def cap(s): return s[0].upper() + s[1:]

def duration(s):
    if s < 90: return f'{words(s)} second{"" if s == 1 else "s"}'
    m, r = divmod(s, 60)
    mins = 'a minute' if m == 1 else f'{words(m)} minutes'
    return mins if r == 0 else f'{mins} {words(r)}'

def exercises():
    src = open(os.path.join(ROOT, 'www', 'counter.js')).read()
    out = {}
    for m in re.finditer(r"^\s*(\w+):\s*\{\s*name:\s*'([^']*)'.*?tip:\s*'([^']*)'", src, re.M):
        out[m.group(1)] = (m.group(2), m.group(3))
    return out

REST = sorted(set(list(range(1, 61)) + list(range(65, 301, 5)) + list(range(330, 601, 30))))
MAXN, MAXSETS = 100, 10

def phrases():
    p = {}
    for n in range(0, MAXN + 1):
        p[f'n-{n}'] = cap(words(n)) + '.'                      # rep counts and 3-2-1
        p[f'reps-{n}'] = f'{cap(words(n))} rep{"" if n == 1 else "s"}.'
        p[f'done-{n}'] = f'Set done, {words(n)} rep{"" if n == 1 else "s"}.'
    for s in REST:
        p[f'rest-{s}'] = f'Rest {duration(s)}.'
    for h in range(1, 10):
        p[f'hund-{h}'] = f'{cap(words(h))} hundred'           # totals over 100: hund-2 + reps-45
    for s in range(1, 61):
        p[f'start-{s}'] = f'Starting in {words(s)} second{"" if s == 1 else "s"}.'
    for m in range(1, MAXSETS + 1):
        for s in range(1, m + 1):
            p[f'set-{s}-{m}'] = f'Set {words(s)} of {words(m)}.'
    for k, (name, tip) in exercises().items():
        if k == 'manual':
            name = 'Your next exercise'
        p[f'ex-{k}'] = f'{name}.'                               # then set-s-m, then Go!
        p[f'next-{k}'] = f'Next up: {name},'
        p[f'tip-{k}'] = tip
    p.update({
        'go': 'Go!', 'letsgo': "Let's go!", 'next': 'Next up,', 'position': 'Get in position.',
        'ten': 'Ten seconds.', 'paused': 'Workout paused.', 'resume': "And we're back.",
        'ended': 'Workout ended.', 'complete': 'Workout complete!', 'nice': 'Nice work.',
        'total': 'Total:', 'sample': "Hi, I'm your coach. Let's get to work.",
    })
    return p

def trim(a, sr, pad=0.04, thr=0.01):
    idx = np.where(np.abs(a) > thr)[0]
    if not len(idx): return a
    s, e = max(0, idx[0] - int(pad * sr)), min(len(a), idx[-1] + int(pad * sr))
    a = a[s:e].copy()
    f = int(0.01 * sr); a[:f] *= np.linspace(0, 1, f); a[-f:] *= np.linspace(1, 0, f)
    return a

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--model-dir', required=True)
    ap.add_argument('--voices', default=','.join(VOICES))
    ap.add_argument('--force', action='store_true')
    ap.add_argument('--only', help='regex of keys to (re)generate')
    a = ap.parse_args()
    from kokoro_onnx import Kokoro
    k = Kokoro(os.path.join(a.model_dir, 'kokoro-v1.0.onnx'), os.path.join(a.model_dir, 'voices-v1.0.bin'))
    ph = phrases()
    for vid in a.voices.split(','):
        kv, label, speed = VOICES[vid]
        d = os.path.join(OUT, vid); os.makedirs(d, exist_ok=True)
        for i, (key, text) in enumerate(ph.items()):
            f = os.path.join(d, key + '.mp3')
            if a.only and not re.search(a.only, key): continue
            if os.path.exists(f) and not a.force and not a.only: continue
            audio, sr = k.create(text, voice=kv, speed=speed, lang='en-us')
            audio = trim(audio, sr)
            wav = f[:-4] + '.wav'; sf.write(wav, audio, sr)
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-ac', '1', '-b:a', '40k', f], check=True)
            os.remove(wav)
            if i % 50 == 0: print(vid, i, '/', len(ph), key, file=sys.stderr)
    man = {'version': 1, 'voices': {v: VOICES[v][1] for v in VOICES}, 'phrases': ph}
    json.dump(man, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=0)

if __name__ == '__main__':
    main()
