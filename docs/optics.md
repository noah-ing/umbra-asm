# How a pixel finds the other side of the disk

[Open the camera](https://noah-ing.github.io/umbra-asm/) · [Source](../src/optics.s)

Put the camera at infinity. Give each pixel a parallel ray, displaced from the center by an impact parameter $b$. Distances are measured in Schwarzschild radii $R_s=2GM/c^2$. At 1× zoom the frame spans $13.9 R_s$ vertically.

## The orbit

A non-rotating black hole is spherically symmetric. Each photon stays in one plane through the center. In that plane write $u=R_s/r$ and measure the swept angle $p$ from the camera. A prime denotes a derivative with respect to $p$. In these units the inward initial conditions and null orbit equation are

$$
u(0)=0,\qquad u'(0)=k=1/b,\qquad u''=\tfrac32u^2-u.
$$

The horizon is $u=1$. A return to $u=0$ means escape. At $b=3\sqrt{3}/2$ the ideal ray asymptotically approaches the circular photon orbit at $r=1.5R_s$. This explains why the image of the shadow appears wider than the horizon. The thin photographic glow near that critical impact parameter is an added exposure effect.

## Seven scalar arithmetic instructions

The assembly advances a difference $d_n=u_n-u_{n-1}$, using $h=\pi/32$. The first integral is $(u')^2=k^2-u^2+u^3$. Differentiate the orbit equation twice and substitute that first integral to get

$$
u''''=3k^2+u-7.5u^2+7.5u^3.
$$

Expanding the centered second difference gives

$$
d_{n+1}=d_n+h^2 u''_n+\frac{h^4}{12}u''''_n+O(h^6).
$$

All the coefficients can be folded ahead of time. Only the constant term depends on the ray. In [the inner loop](../src/optics.s), register `xmm9` holds $u$, `xmm10` holds the difference and `xmm11` holds $h^4 k^2/4$. These seven arithmetic instructions update the difference, followed by the position addition at the top of the next iteration.

```asm
movss xmm0, [rip+c3]
mulss xmm0, xmm9
addss xmm0, [rip+c2]
mulss xmm0, xmm9
addss xmm0, [rip+c1]
mulss xmm0, xmm9
addss xmm0, xmm11
addss xmm10, xmm0
```

The first step uses the Taylor expansion of $u(h)$ through degree seven. A ray stops at the horizon, escape, or 192 steps (three turns). The last segment is interpolated linearly. The near-radial singularity at $b=0$ is handled by clamping the integration input to 0.001. Tiny endpoint angles should be interpreted accordingly.

## Meeting the disk

After undoing camera roll, let $d_y$ be the vertical component of the unit screen direction and $e$ the camera elevation. The signed height above the equatorial plane, divided by radius, is

$$
\sin(e)\cos(p)+d_y\cos(e)\sin(p).
$$

Its first zero is evaluated with a half-angle reduction and a short arctangent polynomial. Subsequent zeros occur exactly 32 steps apart. The solver interpolates $u$ quadratically at these angles. It adds emission when $3R_s<r<18R_s$, then reduces transmission. This makes multiple images of a single disk possible. An escaping ray samples stars in the direction it finally takes.

Emission is a visualization. The disk is thin, with procedural noise sheared at a rate proportional to $r^{-3/2}$. A circular-orbit frequency ratio biases the three color channels by different powers. The camera uses a soft highlight curve and a narrow glow. The model omits spin, travel-time delays, finite disk thickness and radiative transfer. The sky is a stylized projection, and the clock sets animation phase without assigning a mass to the black hole.

## Reading the probe

The plot shows the photon in its own orbital plane, with the incoming ray on the left. Its orientation is independent of the apparent camera roll. Each plotted position comes from re-running `pixel` with a different step limit. The closest radius is estimated from the largest sampled $u$, bounded by the horizon. Angle swept includes the incoming and outgoing arcs. Even a straight unbent ray from infinity to infinity would sweep 180°.

The [reference test](../tests/check.mjs) steps at $\pi/4096$ with double-precision RK4 and finds plane crossings by sign changes. In the 48-ray sample, endpoints and disk counts agree and the maximum endpoint angle difference is about 0.00124 radians. That number applies to the sample only. Very close to the critical orbit, tiny truncation or rounding errors can change both the winding count and the outcome.

## Further reading

- [Eric Bruneton, *Real-time High-Quality Rendering of Non-Rotating Black Holes*](https://arxiv.org/abs/2010.08735) covers the geometry of a thin disk and background stars. UMBRA integrates the orbit per sample.
- [Schwarzschild geodesics and the photon sphere](https://en.wikipedia.org/wiki/Schwarzschild_geodesics) gives background on the effective potential and the critical impact parameter.
