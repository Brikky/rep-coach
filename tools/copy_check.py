"""Has any user-facing text changed since the last content review?

Collects every string a user can see or hear: text and aria-label/title/placeholder in www/index.html,
string literals in the app's JS (markup stripped), exercise names/tips, and every spoken line
(tools/voice/lines.py). Compares them with the snapshot saved at the last review (docs/copy-review/strings.txt).

  python3 tools/copy_check.py --check              # exit 1 and list what changed since the last review
  python3 tools/copy_check.py --list               # print every current string (hand this to the reviewer)
  python3 tools/copy_check.py --record "summary"   # after a review: save the snapshot, log it in docs/copy-review.md

The Release workflow runs --check, so a release can't ship unreviewed copy. Code-only changes don't trip it.
"""
import datetime, hashlib, os, re, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'voice'))
SNAP = os.path.join(ROOT, 'docs', 'copy-review', 'strings.txt')
LOG = os.path.join(ROOT, 'docs', 'copy-review.md')
JS = ['www/counter.js', 'www/exercises.js', 'www/expicker.js', 'www/plans.js', 'www/voice.js', 'www/learn.js', 'www/camera.js']

def js_strings(src):
    src = re.sub(r'/\*.*?\*/', '', src, flags=re.S)
    src = re.sub(r'(^|[\s;{}(),])//[^\n]*', r'\1', src)
    out = []
    for m in re.finditer(r"'((?:[^'\\\n]|\\.)*)'|\"((?:[^\"\\\n]|\\.)*)\"|`((?:[^`\\]|\\.)*)`", src):
        s = next(g for g in m.groups() if g is not None)
        s = re.sub(r'\$\{[^{}]*(\{[^{}]*\}[^{}]*)*\}', ' {x} ', s)   # template expressions -> placeholder
        out += html_text(s) if '<' in s else [s]
    return out

def html_text(h):
    out = re.findall(r'\b(?:aria-label|title|placeholder|alt)="([^"]*)"', h)
    out += re.split(r'<[^>]*>', h)
    return out

def collect():
    items = set()
    def add(kind, s):
        s = re.sub(r'&(nbsp|#160);', ' ', s)  # non-breaking spaces in markup are still copy
        s = re.sub(r'\s+', ' ', s.replace('\\n', ' ')).strip()
        if re.search(r'[A-Za-z]', s) and (' ' in s or re.match(r'[A-Z]', s)) and not re.search(r'[{};=]|=>|\(\)|var\(--', s.replace('{x}', '')):
            items.add(f'{kind}: {s}')
    html = open(os.path.join(ROOT, 'www', 'index.html')).read()
    html = re.sub(r'<style.*?</style>', '', html, flags=re.S)
    for script in re.findall(r'<script[^>]*>(.*?)</script>', html, flags=re.S):
        for s in js_strings(script): add('ui', s)
    html = re.sub(r'<script.*?</script>', '', html, flags=re.S)
    for s in html_text(html): add('ui', s)
    for f in JS:
        p = os.path.join(ROOT, f)
        if os.path.exists(p):
            for s in js_strings(open(p).read()): add('ui', s)
    import lines
    for k, t in lines.phrases().items():
        items.add(f'voice {k}: {t}')
    return sorted(items)

def main():
    a = sys.argv[1:]
    cur = collect()
    if a[:1] == ['--list']:
        print('\n'.join(cur)); return 0
    if a[:1] == ['--record']:
        os.makedirs(os.path.dirname(SNAP), exist_ok=True)
        open(SNAP, 'w').write('\n'.join(cur) + '\n')
        sha = subprocess.run(['git', 'rev-parse', '--short', 'HEAD'], capture_output=True, text=True, cwd=ROOT).stdout.strip()
        fp = hashlib.sha256('\n'.join(cur).encode()).hexdigest()[:12]
        if not os.path.exists(LOG):
            open(LOG, 'w').write('# Copy reviews\n\nEvery content-design review of the app\'s screen text and spoken lines, newest first. '
                                 'The snapshot of what was reviewed is `docs/copy-review/strings.txt`; the Release workflow refuses to ship if the app\'s copy differs from it. See CLAUDE.md.\n\n')
        head, rest = open(LOG).read().split('\n\n', 2)[:2], open(LOG).read().split('\n\n', 2)[2:]
        entry = f'## {datetime.date.today()} · after commit {sha} · {len(cur)} strings · fingerprint {fp}\n\n{" ".join(a[1:]) or "Reviewed."}\n'
        open(LOG, 'w').write('\n\n'.join(head) + '\n\n' + entry + ('\n' + rest[0] if rest else ''))
        print(f'recorded review: {len(cur)} strings, fingerprint {fp}'); return 0
    old = open(SNAP).read().splitlines() if os.path.exists(SNAP) else []
    added, removed = sorted(set(cur) - set(old)), sorted(set(old) - set(cur))
    if not added and not removed:
        print(f'copy unchanged since the last review ({len(cur)} strings)'); return 0
    print(f'User-facing text changed since the last content review ({len(added)} new or edited, {len(removed)} removed):')
    for s in added[:60]: print('  + ' + s)
    for s in removed[:60]: print('  - ' + s)
    print('Run the content-design review before releasing (CLAUDE.md, "Before every release"), then: python3 tools/copy_check.py --record "summary"')
    return 1

if __name__ == '__main__':
    sys.exit(main())
