"""Render an original 48-second orbit with the native UMBRA camera.

python3 tools/cinema.py                   # 1920 by 960 working print
python3 tools/cinema.py --master          # 3840 by 1920, four rays per pixel
python3 tools/cinema.py --preview         # 960 by 480, single sample
Only the renderer computes pixels. FFmpeg downsamples and encodes the frames.
"""
import argparse
import hashlib
import os
import subprocess
import sys
import time
from collections import deque
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

FPS, SECONDS = 24, 48
# Film time, disk elevation, roll, zoom, horizontal and vertical framing.
KEYS = [
    (0,    5.0, -31.0, 0.415,   0.48,  0.09),
    (4,    3.5, -25.0, 0.545,   0.34,  0.06),
    (9,    4.4, -15.0, 0.835,   0.12, -0.03),
    (14,  13.0,  -6.0, 1.075,  -0.09, -0.09),
    (18,  24.0,   3.0, 1.25,   -0.25, -0.17),
    (24,  48.0,  18.0, 1.8,     0.13, -0.31),
    (29,  57.0,  28.0, 2.86,    0.81, -0.55),
    (33.7,38.0,  14.0, 3.58,    1.42, -0.38),
    (37,  20.0,  -4.0, 2.6,     0.96, -0.07),
    (41,   7.8, -16.0, 1.43,    0.29,  0.00),
    (44,   8.4, -13.0, 1.11,    0.06, -0.03),
    (48,  12.0,  -9.0, 0.99,    0.00, -0.08)
]


def camera(t):
    """C1 cubic interpolation with slopes in film seconds."""
    i = next(j for j in range(len(KEYS)-1) if KEYS[j+1][0] >= t)
    a, b = KEYS[i:i+2]
    prev, after = KEYS[max(i-1,0)], KEYS[min(i+2,len(KEYS)-1)]
    span = b[0] - a[0]
    f = (t - a[0])/span
    result = [t*0.78 + 1.6]
    for j in range(1,6):
        m = (b[j]-prev[j])/(b[0]-prev[0]) if i else 0
        n = (after[j]-a[j])/(after[0]-a[0]) if b[0]<SECONDS else 0
        result.append(a[j]+(b[j]-a[j])*f*f*(3-2*f)+span*f*(1-f)*((1-f)*m-f*n))
    return result


def render(number, width, exe='build/umbra'):
    settings = [f'{x:.7f}' for x in camera(number/FPS)]
    return subprocess.check_output([exe,str(width),str(width//2),*settings])


def produce(args):
    width = 3840 if args.master else (960 if args.preview else 1920)
    samples = 2 if args.master else 1
    name = {960:'preview',1920:'print',3840:'master'}[width]
    path = Path('build')/name
    path.mkdir(parents=True, exist_ok=True)
    exe = Path('build/umbra')
    # Resume completed reels only if the camera, executable and format match.
    signature = hashlib.sha256(exe.read_bytes()+Path(__file__).read_bytes()).hexdigest()
    root = path/signature[:16]
    root.mkdir(exist_ok=True)
    program = root/'umbra'
    if not program.exists():
        program.write_bytes(exe.read_bytes())
        program.chmod(0o755)

    def expose(index):
        return render(index,width*samples,str(program))

    start = time.monotonic()
    frames = FPS*SECONDS
    chunk = 3*FPS
    files = []
    with ThreadPoolExecutor(args.jobs) as pool:
        for offset in range(0,frames,chunk):
            dest = root/f'{offset:04d}.mp4'
            files.append(dest)
            if dest.exists():
                continue
            print(f'{time.monotonic()-start:7.1f}s  Start {offset:4d} / {frames}', flush=True)
            opts = ['ffmpeg','-v','error','-y','-f','image2pipe','-framerate',str(FPS),
                    '-vcodec','ppm','-i','-','-filter_threads','2','-vf',
                    f'scale={width}:{width//2}:flags=lanczos:out_color_matrix=bt709',
                    '-c:v','libx264','-preset','veryfast','-crf','15','-threads','3',
                    '-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709',
                    '-color_trc','bt709','-video_track_timescale','90000',str(root/'working.mp4')]
            queue = deque()
            with subprocess.Popen(opts,stdin=subprocess.PIPE) as sink:
                for n in range(offset,offset+chunk):
                    queue.append(pool.submit(expose,n))
                    if len(queue)>args.jobs:
                        sink.stdin.write(queue.popleft().result())
                while queue:
                    sink.stdin.write(queue.popleft().result())
            if sink.returncode:
                raise RuntimeError('Frame encoding failed')
            (root/'working.mp4').replace(dest)
    (root/'reels.txt').write_text(''.join(f"file '{p.name}'\n" for p in files))
    subprocess.run(['ffmpeg','-v','error','-y','-f','concat','-i',str(root/'reels.txt'),
                    '-c','copy','-movflags','+faststart',str(path/'picture.mp4')],check=True)
    print(f'Finished in {time.monotonic()-start:.1f}s at {path}/picture.mp4')


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__)
    quality = ap.add_mutually_exclusive_group()
    quality.add_argument('--master',action='store_true')
    quality.add_argument('--preview',action='store_true')
    ap.add_argument('--jobs',type=int,default=min(8,os.cpu_count() or 1))
    args=ap.parse_args()
    if not 1 <= args.jobs <= 32:
        sys.exit('Expected --jobs in 1..32')
    produce(args)
