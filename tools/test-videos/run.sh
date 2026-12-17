#!/bin/sh
# Rebuilds the rep-counting test set (see README.md here) and runs tools/start-eval.mjs on it.
#   tools/test-videos/run.sh [data dir]          (default: data/)
# Env: POSES=poses.tar.xz  saved pose tracking to skip the slow step
#      VIDEOS=dir          local copies of the Mixkit not-exercising clips (otherwise downloaded)
set -e
cd "$(dirname "$0")/../.."
D=${1:-data}; mkdir -p "$D/idle-videos"
[ -n "$POSES" ] && [ -f "$POSES" ] && { echo "unpacking saved poses from $POSES"; tar xJf "$POSES" -C "$D"; }
grep '^https' tools/test-videos/not-exercising.txt | while read -r u; do
  f="$D/idle-videos/$(basename "$u")"
  [ -s "$f" ] && continue
  if [ -n "$VIDEOS" ] && [ -s "$VIDEOS/$(basename "$u")" ]; then cp "$VIDEOS/$(basename "$u")" "$f"
  else curl -sfL -o "$f" "$u" || { echo "couldn't download $u"; rm -f "$f"; }; sleep 1; fi
done
PY=${PY:-python3}
mkdir -p "$D/ucf-videos"
$PY -I - "$D/ucf-videos" <<'PYEOF'
import sys, os
from remotezip import RemoteZip
out = sys.argv[1]
want = [l.strip() for l in open('tools/test-videos/not-exercising-ucf101.txt') if l.startswith('UCF-101/')]
todo = [f for f in want if not os.path.exists(os.path.join(out, os.path.basename(f)))]
if todo:
    z = RemoteZip('https://huggingface.co/datasets/quchenyuan/UCF101-ZIP/resolve/main/UCF-101.zip')
    for f in todo: open(os.path.join(out, os.path.basename(f)), 'wb').write(z.read(f))
PYEOF
$PY tools/weight-prep.py "$D/idle" --files "$D"/idle-videos/*.mp4
$PY tools/weight-prep.py "$D/ucf" --files "$D"/ucf-videos/*.avi
$PY tools/weight-prep.py "$D/rc" bench_pressing:bench benchpressing:bench front_raise:raise frontraise:raise squat:squat squant:squat \
  push_up:pushup pushups:pushup situp:situp jump_jack:jack jumpjacks:jack
node tools/start-eval.mjs "$D/rc" "$D/idle,$D/ucf" on
