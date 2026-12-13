"""Reproduce the four-instruction orbit recurrence with just Python 3.
Run from the project root. All scale factors refer to R_s=1.
"""
from math import exp, pi, sqrt
from pathlib import Path
import re
import struct

h = pi / 32
s = h*h
bc = 1.5*sqrt(3)
qc = 1/(bc*bc)

# W = u + p2*u**2 + p3*u**3 + p4*u**4. These are the coefficients
# from the centered difference identity in docs/optics.md.
p2 = -5*s/16 - 413*s**2/3840 - 14449*s**3/460800
p3 = 221*s**2/1280 + 23573*s**3/153600
p4 = -14549*s**3/102400
A = s*(1.5 + 5*s/16 + 5*s**2/256 + s**3*(8593/1075200 - 64383*qc/358400))
B0 = s*(-1 + s/12 - s**2/360 + s**3/20160)
B1 = s**3*(243/640 + s*21461/179200)
C = -s**2*(3/8 + s*31/640 + s**2*401/25600)

# Taylor series of u(h) through h**9, grouped by powers of k=1/b.
u1 = h - h**3/6 + h**5/120 - h**7/5040 + h**9/362880
u2 = h**4/8 - h**6/48 + h**8/640
u3 = h**7/112 - 675*h**9/362880

def f32(x):
    return struct.unpack('<f', struct.pack('<f', x))[0]

expected = dict(
    init1=A*u1, init2=A*(u2+p2*u1**2),
    init3=A*(u3+2*p2*u1*u2+p3*u1**3),
    init4=A*(p2*(2*u1*u3+u2**2)+3*p3*u1*u1*u2+p4*u1**4),
    forward1=A, forward2=A*p2, forward3=A*p3, forward4=A*p4,
    inverse1=1/A, inverse2=-p2/A**2, inverse3=(2*p2*p2-p3)/A**3,
    orbit_b0=B0, orbit_b1=B1, orbit_c=A*C, horizon_y=A*(1+p2+p3+p4),
    ring=bc, ring_lo=bc-f32(bc), kcrit=1/bc,
    orbit_q0=2-sqrt(3), orbit_decay=exp(-h),
)
src = Path('src/optics.s').read_text(encoding='utf-8')
constants = dict(re.findall(r'^(\w+):\s+\.float\s+([+0-9eE.\-]+)', src, re.M))
for name, x in expected.items():
    actual = f32(float(constants[name]))
    if f32(x) != actual:
        raise ValueError(f'{name} expected {f32(x)} but assembly has {actual}')
print(len(expected), 'binary32 orbit constants checked')
