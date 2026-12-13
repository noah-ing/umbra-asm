"""Render the UMBRA flyby. Pipe the ordered PPM frames to FFmpeg."""
import math
import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

FPS, SECONDS = 24, 14
WIDTH, HEIGHT = 2304, 1440
WORKERS = min(8, os.cpu_count() or 1)


def frame(number):
    t = number / FPS
    phase = number * math.pi / (FPS * SECONDS - 1)
    elevation = 12 + 26*math.sin(phase)**2 - 14*math.sin(2*phase)
    roll = -9 + 22*math.sin(phase)**2 - 6*math.sin(2*phase)
    zoom = 1 + 0.19*math.sin(2*phase) + 0.20*math.sin(phase)**6
    params = [f'{x:.6f}' for x in (t*1.65, elevation, roll, zoom)]
    return subprocess.check_output(['build/umbra', str(WIDTH), str(HEIGHT), *params])


if __name__ == '__main__':
    with ThreadPoolExecutor(WORKERS) as pool:
        # Backpressure bounds memory even on slow pipes.
        for start in range(0, SECONDS*FPS, WORKERS):
            print(f'Frame {start} / {SECONDS*FPS}', file=sys.stderr)
            for data in pool.map(frame, range(start, min(start+WORKERS, SECONDS*FPS))):
                sys.stdout.buffer.write(data)
