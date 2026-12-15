"""Record (or check) Rep Coach's voice clips with Kokoro-82M (open-weight neural TTS, Apache 2.0).

Lines are defined in tools/voice/lines.py. This writes www/voice/<voice>/<key>.mp3, www/voice/manifest.json
(the lines the app knows) and tools/voice/clips.lock.json (which words each clip was recorded from).

  python3 tools/voice/generate.py --check   # exit 1 if any clip is missing, out of date or no longer used
  python3 tools/voice/generate.py           # record only what changed, delete unused clips

Recording needs: pip install kokoro-onnx soundfile numpy, plus ffmpeg. The model (~350 MB) downloads on
first use to ~/.cache/rep-coach/kokoro (or set --model-dir / REPCOACH_KOKORO_DIR).
"""
import argparse, json, os, re, subprocess, sys, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lines import VOICES, VOICE_DIR, LOCK, ROOT, phrases, clip_hash

MODEL_URL = 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/'
MODEL_FILES = ['kokoro-v1.0.onnx', 'voices-v1.0.bin']
MANIFEST = os.path.join(VOICE_DIR, 'manifest.json')
APP_FILES = [os.path.join(ROOT, 'www', f) for f in ('index.html', 'voice.js', 'learn.js')]

def load(path, default):
    try: return json.load(open(path))
    except (OSError, ValueError): return default

def manifest(ph):
    return {'version': 1, 'voices': {v: VOICES[v]['label'] for v in VOICES}, 'phrases': ph}

def plan():
    """What is out of sync: (to_record [(voice,key,text)], to_delete [paths], problems [str])."""
    ph, lock = phrases(), load(LOCK, {})
    rec, dele, probs = [], [], []
    for v in VOICES:
        d = os.path.join(VOICE_DIR, v)
        for k, t in ph.items():
            if not os.path.exists(os.path.join(d, k + '.mp3')): rec.append((v, k, t)); probs.append(f'missing  {v}/{k}: "{t}"')
            elif lock.get(v, {}).get(k) != clip_hash(v, t): rec.append((v, k, t)); probs.append(f'changed  {v}/{k}: "{t}"')
        for f in sorted(os.listdir(d)) if os.path.isdir(d) else []:
            if f.endswith('.mp3') and f[:-4] not in ph: dele.append(os.path.join(d, f)); probs.append(f'unused   {v}/{f[:-4]}')
    for d in os.listdir(VOICE_DIR) if os.path.isdir(VOICE_DIR) else []:
        if os.path.isdir(os.path.join(VOICE_DIR, d)) and d not in VOICES:
            dele.append(os.path.join(VOICE_DIR, d)); probs.append(f'unused   voice folder {d}/')
    if load(MANIFEST, None) != manifest(ph): probs.append('stale    www/voice/manifest.json')
    # every fixed '@key' the app plays must be a real line
    for f in APP_FILES:
        if os.path.exists(f):
            for k in sorted(set(re.findall(r"""['"`]@([a-z0-9-]+)['"`]""", open(f).read()))):
                if k.endswith('-'):   # family prefix such as '@n-'+count
                    if not any(x.startswith(k) for x in ph): probs.append(f'unknown  {os.path.basename(f)} uses @{k}*, no such lines in tools/voice/lines.py')
                elif k not in ph: probs.append(f'unknown  {os.path.basename(f)} says @{k}, which is not in tools/voice/lines.py')
    return rec, dele, probs

def model_dir(arg):
    d = arg or os.environ.get('REPCOACH_KOKORO_DIR') or os.path.expanduser('~/.cache/rep-coach/kokoro')
    os.makedirs(d, exist_ok=True)
    for f in MODEL_FILES:
        p = os.path.join(d, f)
        if not os.path.exists(p):
            print(f'downloading {f} to {d} ...', file=sys.stderr)
            urllib.request.urlretrieve(MODEL_URL + f, p + '.part'); os.replace(p + '.part', p)
    return d

def trim(np, a, sr, pad=0.04, thr=0.01):
    idx = np.where(np.abs(a) > thr)[0]
    if not len(idx): return a
    a = a[max(0, idx[0] - int(pad * sr)):min(len(a), idx[-1] + int(pad * sr))].copy()
    f = int(0.01 * sr); a[:f] *= np.linspace(0, 1, f); a[-f:] *= np.linspace(1, 0, f)
    return a

def record(todo, mdir):
    import numpy as np, soundfile as sf
    from kokoro_onnx import Kokoro
    k = Kokoro(os.path.join(mdir, MODEL_FILES[0]), os.path.join(mdir, MODEL_FILES[1]))
    lock = load(LOCK, {})
    for i, (v, key, text) in enumerate(todo):
        d = os.path.join(VOICE_DIR, v); os.makedirs(d, exist_ok=True)
        audio, sr = k.create(text, voice=VOICES[v]['kokoro'], speed=VOICES[v]['speed'], lang='en-us')
        wav = os.path.join(d, key + '.wav'); sf.write(wav, trim(np, audio, sr), sr)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-ac', '1', '-b:a', '40k', wav[:-4] + '.mp3'], check=True)
        os.remove(wav)
        lock.setdefault(v, {})[key] = clip_hash(v, text)
        if i % 25 == 0 or i == len(todo) - 1:
            print(f'recorded {i + 1}/{len(todo)}  {v}/{key}', file=sys.stderr)
            save_lock(lock)
    save_lock(lock)

def save_lock(lock):
    ph = phrases()
    lock = {v: {k: h for k, h in sorted(lock.get(v, {}).items()) if k in ph} for v in VOICES}
    json.dump(lock, open(LOCK, 'w'), indent=0, sort_keys=True); open(LOCK, 'a').write('\n')

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--check', action='store_true', help='only report; exit 1 if out of sync')
    ap.add_argument('--model-dir')
    ap.add_argument('--relock', action='store_true', help='mark existing clips as matching the current lines (no recording)')
    a = ap.parse_args()
    rec, dele, probs = plan()
    if a.check:
        if not probs: print(f'voice clips in sync ({len(phrases())} lines x {len(VOICES)} voices)'); return 0
        print(f'{len(probs)} voice clip problem(s):'); [print('  ' + p) for p in probs[:40]]
        if len(probs) > 40: print(f'  ... and {len(probs) - 40} more')
        print('Fix: npm run voice   (python3 tools/voice/generate.py)')
        return 1
    if a.relock:
        save_lock({v: {k: clip_hash(v, t) for k, t in phrases().items()} for v in VOICES}); rec = []
    unknown = [p for p in probs if p.startswith('unknown')]
    if unknown: print('\n'.join(unknown)); return 1
    import shutil
    for p in dele:
        shutil.rmtree(p) if os.path.isdir(p) else os.remove(p); print('deleted', os.path.relpath(p, ROOT), file=sys.stderr)
    if rec: record(rec, model_dir(a.model_dir))
    json.dump(manifest(phrases()), open(MANIFEST, 'w'), indent=0)
    save_lock(load(LOCK, {}))
    print(f'voice clips in sync: recorded {len(rec)}, deleted {len(dele)}')
    return 0

if __name__ == '__main__':
    sys.exit(main())
