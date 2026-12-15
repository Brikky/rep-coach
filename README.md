# Rep Coach

A phone and tablet web app that watches you through the camera, counts your reps and sets, and runs your rest timers.

- Build workouts: exercises, sets, reps, rest. Saved on the device.
- On-device pose tracking with MediaPipe Pose Landmarker (lite model). No video leaves the device.
- Camera counting for squats, push-ups, bicep curls, shoulder press, bench press, lunges, jumping jacks, sit-ups, front raises and bent-over rows. Anything else: tap +1.
- Rest starts by itself when you hit your target reps or stop moving for 5 seconds.
- Sound: spoken coaching, timer beeps only, or silent (the timer still shows).
- Get-ready countdown, pause, camera switch, recent-workout history, works offline after the first visit and can be added to the home screen.

## Install on Android

1. **Download the APK.** Open the [latest release](https://github.com/Brikky/rep-coach/releases/latest) and tap the `RepCoach-….apk` file under **Assets**. The download works best in Chrome on the phone itself. On a computer, download it there and send it to the phone (for example by Google Drive, email or USB).
2. **Allow the install.** Open the downloaded file. Android will say installs from this source aren't allowed. Tap **Settings** and turn on **Allow from this source** for the app you opened it with (Chrome or Files), then go back.
3. **Install.** Tap **Install**. If Google Play Protect warns about an unknown app, tap **More details**, then **Install anyway**. This shows up because the app doesn't come from the Play Store.
4. **Open Rep Coach** and allow camera access when it asks.

**Updating:** install a newer APK the same way. It replaces the old one and keeps your workouts.

**Who can download it:** this repository is private, so only people with access to it on GitHub can open the releases page. To share with someone else, either add them as a collaborator (Settings → Collaborators), or download the APK yourself and send them the file.

Needs Android 7.0 or newer. For best counts, prop the phone 2 to 3 m away with your whole body in view.

**Making a new release (maintainers):** push a tag, for example `git tag v1.0.1 && git push origin v1.0.1`. The Release workflow builds the APK and attaches it to a release with that name. You can also run it by hand: Actions → Release → Run workflow, and type the version.

## Install the apps

The web app in `www/` is wrapped with Capacitor into native apps (`android/`, `ios/`). In the app, speech and keep-screen-awake use native plugins.

- **Android:** every push builds an APK (Actions → Android → artifact `rep-coach-android-apk`). Locally: `npm ci && npm run android:apk` (needs JDK 21 and the Android SDK). Install with `adb install` or open the APK on the phone and allow installs from that source. The CI job also runs the app in an emulator and drives it to check camera, pose tracking and counting.
- **iPhone and iPad:** one universal app. CI builds it for the simulator and screenshots it on iPhone and iPad. To put it on a real device it has to be signed: open `ios/App/App.xcodeproj` in Xcode and Run (free Apple ID, re-install every 7 days), or use TestFlight with a paid Apple Developer account.

## Run it in a browser

The camera needs https (or `localhost`). Any static host works: GitHub Pages, Netlify, Cloudflare Pages.
Locally: `npm run serve` then open http://localhost:8765.

Tips for good counts: prop the device 2 to 3 m away so your whole body is in view. Side-on is best for squats, push-ups, curls, lunges, sit-ups and rows; facing the camera is best for jumping jacks and shoulder press.

## How counting works

`counter.js` watches one joint angle per exercise (for example hip–knee–ankle for squats), measured in 3D from MediaPipe's world landmarks, averaged over both sides of the body. It learns your range of motion from the last 6 seconds and counts a rep each time you travel most of the way to the end of that range and back. A minimum depth (`lim`) and minimum range (`amp`) stop small fidgets from counting.

## Testing against real videos

`test.html?v=<video>&ex=squat` runs the same counter over a video frame by frame. `tools/` has the batch rig used to tune it on the RepCount dataset (hand-counted workout clips):

1. Put clips in `data/clips/`, a manifest at `data/clips.json` (`[{"file":"clips/x.mp4","ex":"squat","expected":10}]`), and 15 fps webm copies in `data/c15/`.
2. Serve the repo root on port 8766 and run `node tools/dump.js lite ../data/c15/*.webm` to extract poses.
3. `node tools/eval.mjs lite` prints accuracy per exercise; `tools/grid.mjs` sweeps thresholds.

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
