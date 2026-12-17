# Rep Coach

Camera rep-counting workout app. Web app in `www/`, wrapped for Android/iOS with Capacitor. See README.md.

## Voice lines

- Every spoken line is defined in `tools/voice/lines.py` (exercise names and tips come from `www/exercises.js` and `LIB` in `www/counter.js`). The app plays them as `@key`.
- After changing any line, run `npm run voice` (re-records only changed clips). The pre-commit hook and the Voice workflow do this too; `npm run voice:check` must pass.

## Rep counting changes

Check any change to counting (`www/counter.js`, `weights.js`, `setcount.js`, `gesture.js`) against the saved test videos, before and after: `tools/test-videos/run.sh` (see `tools/test-videos/README.md`). It reports real sets counted within 1 rep, reps counted before people start, and false reps on clips of people not exercising. Don't trade more false reps for accuracy without saying so.

## Before every release

Releases are made by Actions → Release → Run workflow with a version like `v1.2.0`. Before running it:

1. **Content-design review.** Run `python3 tools/copy_check.py --check`. If it reports changes (or a review was asked for), run a content-designer review of all screen text and spoken lines, including any new screens: give the reviewer `python3 tools/copy_check.py --list` and the files `www/index.html`, `www/plans.js`, `www/counter.js`, `www/exercises.js`, `tools/voice/lines.py`. House style: plain and friendly, sentence case, verb-first tips, sound modes are Voice / Beeps / Silent, say "rep tracking" (not "pose tracker"), screen and voice use the same words (e.g. "Next up", "Workout complete"), no symbols in spoken lines.
2. Apply the fixes, then `npm run voice` to re-record changed lines.
3. Record the review: `python3 tools/copy_check.py --record "one-line summary of what changed"` and commit `docs/copy-review*`. The Release workflow fails if the app's copy differs from the last recorded review.
4. Voice and Android CI green on main, then run the Release workflow.
