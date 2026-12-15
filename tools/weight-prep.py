# Prepare RepCount videos for tools/weight-eval.mjs: small grey frames (what the weight tracker sees)
# and MediaPipe pose landmarks (what body tracking sees), both at 12 frames a second like the app.
#   pip install pylance mediapipe opencv-python-headless numpy   (and ffmpeg on PATH)
#   python3 tools/weight-prep.py data/weights bench_pressing:bench front_raise:raise squat:squat
# Reads only the needed rows of lmms-lab-eval/repcounta-lance (test split) from Hugging Face.
import sys, os, json, math, subprocess, tempfile
import numpy as np, cv2, lance, mediapipe as mp
from mediapipe.tasks.python import vision, BaseOptions
out, pairs = sys.argv[1], [a.split(':') for a in sys.argv[2:]]
os.makedirs(out, exist_ok=True)
MODEL = os.path.join(os.path.dirname(__file__), '../www/mp/pose_landmarker_lite.task')
ds = lance.dataset('hf://datasets/lmms-lab-eval/repcounta-lance/data/test.lance')
t = ds.to_table(columns=['video_id', 'action_type', 'count', 'cycle_bounds_json', 'video_ext'], with_row_id=True).to_pandas()
acts = dict(pairs); t = t[t.action_type.isin(acts)]
man = []
for (_, r), blob in zip(t.iterrows(), ds.take_blobs('video_blob', ids=t._rowid.tolist())):
    name = r.video_id
    with tempfile.NamedTemporaryFile(suffix='.' + r.video_ext.lstrip('.')) as f:
        f.write(blob.readall()); f.flush()
        W, H, fr = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,r_frame_rate',
                                   '-of', 'csv=p=0', f.name], capture_output=True, text=True).stdout.split('\n')[0].split(',')
        fps = eval(fr); h = int(round(int(H) * 320 / int(W) / 2)) * 2
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f.name, '-vf', f'fps=12,scale=320:{h}', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True).stdout
    rgb = np.frombuffer(raw, np.uint8).reshape(-1, h, 320, 3)
    s = math.sqrt(160 * 120 / (320 * h)); sw, sh = round(320 * s), round(h * s)  # WeightTracker.size
    grey = np.stack([cv2.resize(cv2.cvtColor(x, cv2.COLOR_RGB2GRAY), (sw, sh), interpolation=cv2.INTER_AREA) for x in rgb])
    grey.tofile(f'{out}/{name}.small.u8'); json.dump([len(grey), sw, sh], open(f'{out}/{name}.small.json', 'w'))
    lmk = vision.PoseLandmarker.create_from_options(vision.PoseLandmarkerOptions(base_options=BaseOptions(model_asset_path=MODEL), running_mode=vision.RunningMode.VIDEO, num_poses=1))
    P = []
    for i, x in enumerate(rgb):
        res = lmk.detect_for_video(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(x)), int(i * 1000 / 12))
        P.append([[a.x, a.y, a.z, a.visibility] for a in res.pose_landmarks[0]] + [[a.x, a.y, a.z, 0] for a in res.pose_world_landmarks[0]] if res.pose_landmarks else None)
    json.dump(P, open(f'{out}/{name}.pose.json', 'w'))
    b = json.loads(r.cycle_bounds_json) if r.cycle_bounds_json else []
    fl = [v for y in b for v in (y if isinstance(y, list) else [y])]
    man.append(dict(name=name, ex=acts[r.action_type], count=int(r['count']), seg=[min(fl) / fps, max(fl) / fps] if fl else None))
    print(name, len(grey), flush=True)
json.dump(man, open(f'{out}/clips.json', 'w'), indent=0)
