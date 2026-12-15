"""Every line Rep Coach can say, in one place.

The app speaks by stitching clips: www/voice.js plays 'www/voice/<voice>/<key>.mp3'. This file is the single
source of those keys and their words. Exercise names and tips come from www/exercises.js and www/counter.js
(LIB), so adding an exercise there adds its lines here automatically.

After changing anything here (or an exercise in counter.js) the clips must be re-recorded:
  npm run voice        (tools/voice/generate.py; the git pre-commit hook and the Voice CI job do this for you)
Standard library only, so the sync check runs anywhere.
"""
import hashlib, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
VOICE_DIR = os.path.join(ROOT, 'www', 'voice')
LOCK = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'clips.lock.json')

# app voice id -> Kokoro voice, label in the app, speed. Changing a voice's settings re-records its clips.
VOICES = {
    'heart':   {'kokoro': 'af_heart',   'label': 'Natural, female', 'speed': 1.05},
    'michael': {'kokoro': 'am_michael', 'label': 'Natural, male',   'speed': 1.05},
}

# One-off lines. Key -> words. Keys used by index.html as '@key'.
FIXED = {
    'setdone': 'Set done.',
    'go': 'Go!',
    'letsgo': "Let's go!",
    'next': 'Next up,',
    'position': 'Get in position.',
    'ten': 'Ten seconds.',
    'paused': 'Workout paused.',
    'resume': "And we're back.",
    'ended': 'Workout ended.',
    'complete': 'Workout complete!',
    'nice': 'Nice work!',
    'total': 'Total:',
    'sample': "Hi, I'm your coach. Let's get to work.",
    'teach-reps': 'Do about five full reps, then tap Done.',
    'teach-howmany': 'How many reps did you do?',
    'teach-got': "Got it. I've learned that one.",
    # camera-angle fixes (www/camera.js VIEW_MSG: keep the words the same)
    'cam-side': 'Turn side-on to the camera.',
    'cam-sidelie': 'Move the camera to your side.',
    'cam-front': 'Face the camera.',
}

# Ranges for the numbered families below.
MAX_REPS = 100                      # n-*, reps-*  (bigger totals: hund-* + reps-*)
MAX_DONE = 20                       # done-*; above this the app just says 'setdone'
MAX_SETS = 10                       # set-<s>-<of>
READY_SECONDS = range(1, 61)        # start-*
REST_SECONDS = sorted(set(list(range(1, 61)) + list(range(65, 301, 5)) + list(range(330, 601, 30))))  # rest-*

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
def plural(n, w): return f'{w}{"" if n == 1 else "s"}'

def duration(s):
    if s < 90: return f'{words(s)} {plural(s, "second")}'
    m, r = divmod(s, 60)
    mins = 'a minute' if m == 1 else f'{words(m)} minutes'
    return mins if r == 0 else f'{mins} {words(r)}'

def exercises():
    # The exercise catalogue (www/exercises.js rows: ['id', 'Name', 'profile', 'Tip.', 'aliases']), then the
    # originals in counter.js, whose names and tips win for the ids both define.
    cat = open(os.path.join(ROOT, 'www', 'exercises.js')).read()
    ex = {m.group(1): (m.group(2), m.group(3)) for m in
          re.finditer(r"^\s*\['(\w+)',\s*'([^']*)',\s*'\w+',\s*'([^']*)'", cat, re.M)}
    src = open(os.path.join(ROOT, 'www', 'counter.js')).read()
    ex.update({m.group(1): (m.group(2), m.group(3)) for m in
               re.finditer(r"^\s*(\w+):\s*\{\s*name:\s*'([^']*)'.*?tip:\s*'([^']*)'", src, re.M)})
    return ex

def phrases():
    p = {}
    for n in range(0, MAX_REPS + 1):
        p[f'n-{n}'] = cap(words(n)) + '.'                         # rep counts and 3-2-1
        p[f'reps-{n}'] = f'{cap(words(n))} {plural(n, "rep")}.'
    for n in range(1, MAX_DONE + 1):    # 0 reps: just 'Set done.'
        p[f'done-{n}'] = f'Set done, {words(n)} {plural(n, "rep")}.'
    for h in range(1, 10):
        p[f'hund-{h}'] = f'{cap(words(h))} hundred'
    for s in REST_SECONDS:
        p[f'rest-{s}'] = f'Rest {duration(s)}.'
    for s in READY_SECONDS:
        p[f'start-{s}'] = f'Starting in {words(s)} {plural(s, "second")}.'
    for m in range(1, MAX_SETS + 1):
        for s in range(1, m + 1):
            p[f'set-{s}-{m}'] = f'Set {words(s)} of {words(m)}.'
    for k, (name, tip) in exercises().items():
        if k == 'manual': name = 'Your own exercise'
        p[f'ex-{k}'] = f'{name}.'
        p[f'next-{k}'] = f'Next up: {name},'
        p[f'tip-{k}'] = tip
    p.update(FIXED)
    return p

GEN_VERSION = 1  # bump to re-record everything (e.g. after changing trimming or encoding in generate.py)
def clip_hash(voice, text):
    v = VOICES[voice]
    return hashlib.sha1(f"{GEN_VERSION}|{v['kokoro']}|{v['speed']}|{text}".encode()).hexdigest()[:12]
