# Rep Coach

Prop up your phone or tablet, start a workout, and Rep Coach watches you through the camera. It counts your reps and sets, starts your rest timer, and can talk you through it.

---

## 📲 Install on Android

### ⬇️ [Download the latest APK](https://github.com/Brikky/rep-coach/releases/latest)

On the release page, tap **`RepCoach-v….apk`** under **Assets**.

### Steps

| | What to do |
|---|---|
| **1** | On your Android phone, open the link above in **Chrome** and download the `.apk` file. |
| **2** | Open the downloaded file (from the download notification, or in the **Files** app under **Downloads**). |
| **3** | If Android says *"For your security, your phone is not allowed to install unknown apps from this source"*, tap **Settings**, turn on **Allow from this source**, then press back. |
| **4** | Tap **Install**. If Play Protect warns about an unknown app, tap **More details → Install anyway**. (This appears because the app isn't from the Play Store.) |
| **5** | Open **Rep Coach** and tap **Allow** when it asks to use the camera. |

> **Updating:** download the newer APK and install it the same way. It replaces the old version and keeps your workouts.

> **Requirements:** Android 7.0 or newer.

> **Sharing:** anyone can download it. Just send them the link above.

---

## 🍎 Install on iPhone / iPad

Apple only lets signed apps onto a device, so this is done from a Mac with Xcode:

1. Clone this repo, then run `npm ci` and `npx cap sync ios`.
2. Open `ios/App/App.xcodeproj` in Xcode.
3. Under **Signing & Capabilities**, pick your **Team**.
4. Plug in your iPhone or iPad, select it at the top of Xcode, and press **Run** (⌘R).
5. On the device: **Settings → General → VPN & Device Management →** tap your developer certificate **→ Trust**. Turn on **Developer Mode** if asked.

> With a free Apple account the app stops opening after 7 days. Press **Run** in Xcode again to renew it.

---

## 💪 Using it

- **Build a workout:** add exercises with sets, reps and rest time. Workouts are saved on the device.
- **Set up the camera:** prop the device 2 to 3 m away with your whole body in view. Side-on works best for squats, push-ups, curls, lunges, sit-ups and rows. Facing the camera works best for jumping jacks and shoulder press.
- **Counted by the camera:** squats, push-ups, bicep curls, shoulder press, bench press, lunges, jumping jacks, sit-ups, front raises, bent-over rows. For anything else, tap **+1**.
- **Weights help too:** for lifts with a barbell, dumbbell or machine handle (bench press, presses, curls, rows, raises, squats, deadlifts and more), Rep Coach also follows the weight itself and counts from whichever it can see better. That keeps counting when your body is hard to see, like a bench press filmed from the head end or with a spotter in view. A dashed box shows what it's following.
- **Teach it a new exercise:** tap **Teach a new exercise**, name it, tap Record, do about 5 full reps and tap **Done**. Say how many reps you did and Rep Coach works out which joint or body movement goes up and down with each rep, then counts it from then on. Set the camera up the same way when you do it later.
- **Gets better with you:** on the rest screen you can fix the count of the set you just did. When the camera was off by 2 or more, Rep Coach re-fits that exercise's counting to how you move, using your last couple of sets.
- **Weight:** set a weight per exercise (kg or lb in settings). Change it on the rest screen if you went heavier or lighter; the next sets and next workout start from there.
- **Getting set isn't counted:** each set starts with *Hold still to start*. Counting begins once you hold still in your start position for a moment (or are clearly doing steady reps), so walking back, picking up the weights or unracking the bar doesn't count. Small moves, like holding the weights still, don't count either.
- **Hand signal:** hold up an open hand for 3 s to start a set, finish it, or skip your rest. With the hand signal on, the first set waits for it after the get-ready countdown.
- **Set done:** one tap ends the set; you never tap per rep.
- **Rest timer:** starts by itself when you hit your target reps, or when you finish the set with the hand signal or Set done.
- **Sound:** spoken coaching, timer beeps only, or silent (the timer still shows).

Video never leaves your device. Pose tracking runs on the device with MediaPipe.

---

## 🛠 For developers

<details>
<summary>Project layout, building, releasing and testing</summary>

### Layout
- `www/`: the app itself (plain HTML/JS). `counter.js` holds the rep-counting logic.
- `android/`, `ios/`: native shells made with Capacitor 8. In the app, speech and keep-screen-awake use native plugins.
- `tools/`: scripts for measuring counting accuracy on video. `tools/weight-prep.py` + `tools/weight-eval.mjs` compare body, weight and combined counting on RepCount videos.

### Run in a browser
`npm run serve`, then open http://localhost:8765. The camera needs `localhost` or https.

### Build the Android APK
`npm ci && npm run android:apk` (needs JDK 21 and the Android SDK). The APK ends up in `android/app/build/outputs/apk/debug/`.

### Publish a new release
**Actions → Release → Run workflow**, then type a version such as `v1.0.1`. The workflow builds the APK and publishes a GitHub Release with it attached. Pushing a `v*` tag does the same thing.

### CI
- **Android** (every push to `main`): builds the APK, installs it on an emulator and drives the app to check that the camera, pose tracking, rep counting and rest timer work.
- **iOS** (run by hand): builds for the simulator and screenshots it on iPhone and iPad.

### How counting works
`counter.js` watches one joint angle per exercise (for example hip–knee–ankle for squats), measured in 3D from MediaPipe's world landmarks and averaged over both sides of the body. It learns your range of motion from the last 6 seconds and counts a rep each time you go most of the way to the end of that range and back. A minimum depth (`lim`) and minimum range (`amp`) keep small fidgets from counting.

### Testing against real videos
`www/test.html?v=<video>&ex=squat` runs the same counter over a video frame by frame. `tools/` has the batch rig used to tune it on the RepCount dataset (hand-counted workout clips):

1. Put clips in `data/clips/`, a manifest at `data/clips.json` (`[{"file":"clips/x.mp4","ex":"squat","expected":10}]`), and 15 fps webm copies in `data/c15/`.
2. Serve the repo root on port 8766, then run `node tools/dump.js lite ../data/c15/*.webm` to extract poses.
3. `node tools/eval.mjs lite` prints accuracy for each exercise. `tools/grid.mjs` sweeps the thresholds.

</details>

## Accuracy (v1)

Measured on RepCount clips (real gym and home footage, often messy: cuts, machines, odd angles). "Fresh" is the validation split, which was not used for tuning.

| Exercise | Fresh clips | Within 1 rep | Avg. miss | Avg. % off |
|---|---|---|---|---|
| Jumping jacks | 15 | 11 | 0.7 | 9% |
| Squats | 16 | 12 | 1.0 | 17% |
| Front raises | 19 | 13 | 1.2 | 21% |
| Push-ups | 18 | 8 | 2.9 | 32% |
| Bench press | 13 | 4 | 3.5 | 37% |
| Sit-ups | 18 | 9 | 4.8 | 38% |

Shoulder press scored 4 of 4 exact on hand-counted clips. Curls, lunges and rows use the same method but had no labelled clips to check against.

### Taught exercises

Checked with `tools/teach-eval.mjs` on 52 RepCount clips that have per-rep timestamps: the first 5 reps of each clip are the "demo", and the rest of the clip is counted with what was learned.

- Pull-ups (not a built-in exercise): 6 of 7 clips within 1 rep.
- Across all 52 clips: 37 within 1 rep, about the same as the built-in settings on the exercises the app already knows.
- Battle ropes (fast, small waves) mostly don't work yet.

## Coaching voice

Spoken lines are stitched from short clips in `www/voice/<voice>/` (about 590 per voice, ~5 MB), recorded with the open-weight [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) neural TTS (Apache 2.0). `www/voice.js` plays them with Web Audio and falls back to the device voice for any words with no clip, such as a custom exercise name.

- **Every line lives in `tools/voice/lines.py`** (exercise names and tips come from `LIB` in `www/counter.js`). The app refers to lines as `@key`.
- `npm run voice:check` lists clips that are missing, recorded from old words, or no longer used, and any `@key` in the app that isn't a line. `npm run voice` records just those and deletes unused ones (`tools/voice/clips.lock.json` remembers the words each clip was recorded from). The model downloads on first run.
- **Pre-commit hook** (`.githooks/pre-commit`, turned on by `npm install`): if lines changed, it re-records the clips and adds them to the commit. It needs `kokoro-onnx soundfile numpy` (in `.venv` or `python3`) and ffmpeg; without them it stops the commit and explains.
- **CI** (Actions → Voice): on every push that touches lines, it records any out-of-date clips and commits them back to the branch, so clips can't drift even if the hook was skipped.
- `node tools/voice-test.js heart` runs a short workout in Chromium and checks that clips, not the device voice, did the talking.
