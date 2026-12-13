"""Check the default stellar plate from src/sun.s. Python 3.9+."""
from hashlib import sha256
from pathlib import Path
import sys

path = Path(sys.argv[1]) if len(sys.argv) > 1 else Path('build/sun.ppm')
plate = path.read_bytes()
header = b'P6\n3072 3072\n255\n'
assert plate.startswith(header)
rgb = memoryview(plate)[len(header):]
width = 3 * 3072
assert len(rgb) == width * 3072
for y in range(3072):
    row = rgb[y*width:(y+1)*width]
    margin = width if y < 24 or y >= 3048 else 3*24
    assert not any(row[:margin]) and not any(row[-margin:]), y
assert sha256(plate).hexdigest() == '80fc1bc4d1fcb4af3b0b837634772f09cbc36db3bfe96308e7304ebad7c62a02'
print('Stellar plate dimensions, black border and SHA-256 verified')
