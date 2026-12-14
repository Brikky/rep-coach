# Rep Coach

A phone and tablet web app that watches you through the camera, counts your reps and sets, and runs your rest timers.

- Build workouts: exercises, sets, reps, rest. Saved on the device.
- On-device pose tracking with MediaPipe Pose Landmarker (lite model). No video leaves the device.
- Camera counting for squats, push-ups, bicep curls, shoulder press, bench press, lunges, jumping jacks, sit-ups, front raises and bent-over rows. Anything else: tap +1.
- Rest starts by itself when you hit your target reps or stop moving for 5 seconds.
- Sound: spoken coaching, timer beeps only, or silent (the timer still shows).
- Get-ready countdown, pause, camera switch, recent-workout history, works offline after the first visit and can be added to the home screen.

## Run it

The camera needs https (or `localhost`). Any static host works: GitHub Pages, Netlify, Cloudflare Pages.
Locally: `npx http-server -p 8765 .` then open http://localhost:8765.

Tips for good counts: prop the device 2 to 3 m away so your whole body is in view. Side-on is best for squats, push-ups, curls, lunges, sit-ups and rows; facing the camera is best for jumping jacks and shoulder press.

## How counting works

`counter.js` watches one joint angle per exercise (for example hip–knee–ankle for squats), measured in 3D from MediaPipe's world landmarks, averaged over both sides of the body. It learns your range of motion from the last 6 seconds and counts a rep each time you travel most of the way to the end of that range and back. A minimum depth (`lim`) and minimum range (`amp`) stop small fidgets from counting.

## Testing against real videos

`test.html?v=<video>&ex=squat` runs the same counter over a video frame by frame. `tools/` has the batch rig used to tune it on the RepCount dataset (hand-counted workout clips):

1. Put clips in `data/clips/`, a manifest at `data/clips.json` (`[{"file":"clips/x.mp4","ex":"squat","expected":10}]`), and 15 fps webm copies in `data/c15/`.
2. Serve the repo root on port 8766 and run `node tools/dump.js lite ../data/c15/*.webm` to extract poses.
3. `node tools/eval.mjs lite` prints accuracy per exercise; `tools/grid.mjs` sweeps thresholds.
