"""python tools/custom/flash.py <slug> ... : finds one-frame flashes in out/<slug>.mp4: a coarse block that jumps away for one frame and comes straight back, while the picture around that moment is otherwise calm."""
import subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
W, H = 18, 32
def find(f):
    f = f.astype(float); a, b, c = f[:-2], f[1:-1], f[2:]
    s = np.where((b - a) * (b - c) > 0, np.minimum(abs(b - a), abs(b - c)), 0).max((1, 2))   # biggest there-and-back jump of any block
    return [(round((i + 1) / 30, 2), int(s[i])) for i in range(len(s)) if s[i] > 18 and s[i] > 4 * np.median(s[max(0, i - 6):i + 7])]
def scan(s):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'shows/{s}/out/{s}.mp4', '-vf', f'scale={W}:{H}:flags=area', '-pix_fmt', 'gray', '-f', 'rawvideo', '-'], capture_output=True, check=True).stdout
    return s, find(np.frombuffer(r, np.uint8).reshape(-1, H, W))
t = np.tile(np.linspace(60, 200, 60)[:, None, None], (1, H, W)); assert find(t) == []; t[30, 5:9, 5:9] = 0; assert [x[0] for x in find(t)] == [1.0]   # self-check: steady fade passes, one black block is found
with ThreadPoolExecutor(3) as p:
    for s, h in p.map(scan, sys.argv[1:]): print(s, h or 'no flashes')
