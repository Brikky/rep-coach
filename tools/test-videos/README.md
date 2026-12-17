# Test videos

Rep counting is checked against two sets of videos, so every fix is measured on the same clips:

- **Real sets** (RepCount test split on Hugging Face, `lmms-lab-eval/repcounta-lance`): 116 sets of bench press,
  front raises, squats, push-ups, sit-ups and jumping jacks with hand-counted reps, including what people do
  before the first rep.
- **People not exercising** (`not-exercising.txt`): free Mixkit stock clips of people sitting, standing, waiting,
  talking, on the phone, and resting or getting set up in a gym. Every rep counted on these is a false one.
  The videos themselves aren't committed (they're stock footage under Mixkit's own licence); the list holds their download links.
- **More people not exercising** (`not-exercising-ucf101.txt`): 48 clips from the UCF101 research dataset of
  writing on a board, walking a dog, typing, playing guitar, haircuts, blow-drying, cutting food, tai chi,
  billiards, archery, bowling and golf swings. Also not committed; `run.sh` fetches them from a Hugging Face copy.

Rebuild everything and run the check:

    pip install pylance mediapipe opencv-python-headless numpy remotezip   (and ffmpeg; on Linux also libegl1 libgles2 libgl1)
    tools/test-videos/run.sh [data dir]

The slow step is pose tracking (about 25 minutes on 4 cores). If a saved copy of the tracked poses is
available (`POSES=path/to/poses.tar.xz`), it is unpacked first and that step is skipped.

In the Rep Coach project, a copy of everything is in the project files under `test-videos/` (the clips and
`poses.tar.xz`), so from a project session:

    POSES=/mnt/project-files/test-videos/poses.tar.xz VIDEOS=/mnt/project-files/test-videos/mixkit tools/test-videos/run.sh
