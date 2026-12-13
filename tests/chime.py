"""Compare the actual bell delays against the eclipse measurements."""
import csv
from pathlib import Path
from statistics import median
import struct
import subprocess
from tempfile import TemporaryDirectory
from contact import primary, seconds, PRIMARY

with open("data/aa-dor.csv", newline="") as f:
    points = [(float(r["btjd"]), float(r["flux"])) for r in csv.DictReader(f)]
delay = round(median(seconds(primary(points), PRIMARY))/60, 2)
frames = round(8*48000*delay/(1440*PRIMARY[1]))
with TemporaryDirectory() as tmp:
    dest = Path(tmp)/'events.bin'
    subprocess.run(["objcopy", "-O", "binary", "--only-section=.rodata",
                    "build/chime.o", dest], check=True)
    events = dest.read_bytes()
starts = [struct.unpack_from("<I", events, 28*i)[0] for i in range(8)]
assert starts[::2] == [48000*t for t in (1, 9, 17, 24)]
assert [b-a for a, b in zip(starts[::2], starts[1::2])] == [
    frames, (frames+1)//2, (frames+8)//16, 0]
assert events[28*6+12:28*6+20] == events[28*7+12:28*7+20]

pcm = Path("build/chime.s16le").read_bytes()
assert len(pcm) == 4*48000*40
assert not any(pcm[:480*4]) and not any(pcm[-4800*4:])
assert pcm == subprocess.check_output(["build/chime"])
peak = max(map(abs, memoryview(pcm).cast('h')))
assert 18000 < peak < 24000
print(f"Two Clocks. {delay:.2f} min mapped to {frames} frames. Identical renders, peak {peak}.")
