# How one pixel sees the far side of the disk

[Open the camera](https://noah-ing.github.io/umbra-asm/) · [Read the assembly](../src/optics.s) · [Check the numbers](../tests/orbits.mjs)

Pick a point just outside the dark center. Follow the ray backward from the camera. It can pass through the glowing disk, swing around the hole and cross the disk again, all on its way to the same pixel. Those crossings show different parts of the disk at different emission times.

For example, a ray with impact parameter $b=2.59835005$ sweeps about **681.79°** before it escapes. That angle includes the ordinary 180° sweep of a straight ray passing the origin. Move inward by about $0.00028$ Schwarzschild radii and the photon falls in.

## Set the scale

The camera is orthographic, at infinity. Lengths are in Schwarzschild radii $R_s=2GM/c^2$ and times are in $R_s/c$. At 1× zoom the picture spans $13.9R_s$ vertically. The apparent offset of a ray from the center is its impact parameter $b$.

Every photon orbit around a non-spinning black hole lies in a plane through the center. Write $u=R_s/r$ and let $p$ be the swept angle in that plane, starting on the camera side. Primes denote derivatives with respect to $p$. Put $k=1/b$ and $Q=k^2$. The Schwarzschild equation for light and its first integral are

$$
u(0)=0,\qquad u'(0)=k,\qquad u''=\tfrac32u^2-u,
$$

$$
(u')^2=Q-u^2+u^3.
$$

The horizon is $u=1$. Returning to $u=0$ means escape. The photon sphere has radius $1.5R_s$, while the critical impact parameter is $b_c=3\sqrt{3}/2$. Those are different distances. The latter sets the apparent radius of the shadow for background light.

## Four arithmetic instructions for the radial update

The step is $h=\pi/32$. The solver changes variables from $u$ to a smooth quartic $Y(u)$, chosen so its centered second difference is very nearly quadratic. Keeping the difference $d_n=Y_n-Y_{n-1}$ gives

$$
d_{n+1}=d_n+Y_n(Y_n+B)+C,\qquad Y_{n+1}=Y_n+d_{n+1}.
$$

The regular path in [optics.s](../src/optics.s) uses these instructions to update $d$. The position addition comes at the top of the next iteration. Travel time, plane intersections, termination checks and the special critical path are additional work.

```asm
movss xmm0, xmm9      # Y
addss xmm0, xmm15     # Y + B
mulss xmm0, xmm9
addss xmm0, xmm11     # + C
addss xmm10, xmm0     # update d
```

### Where the coefficients come from

For any polynomial $F(u)$ the chain rule and the first integral give the operator

$$
L F = (Q-u^2+u^3) F''(u)+(1.5u^2-u) F'(u).
$$

Here the derivatives on the right are with respect to $u$. Applying $L$ takes two angular derivatives. With $s=h^2$, expand the centered second difference of an unknown polynomial $W$ in even powers of $h$.

$$
\Delta^2 W = sLW+\frac{s^2}{12}L^2 W+\frac{s^3}{360}L^3 W+\frac{s^4}{20160}L^4 W+O(s^5).
$$

Start with $W=u$. At each order in $s$, add terms in $u^2,u^3,\ldots$ to $W$ until the expansion matches $A(Q)W^2+BW+C_W$ through that order. For instance, $W=u-5su^2/16+O(s^2)$ cancels the first unwanted cubic term after re-expression in $W$.

The implementation fixes the scale at $A_c=A(4/27)$ and uses $Y=A_c W$, $C=A_c C_W$. This removes one multiply in the inner loop. The first dependence of $A$ on $Q$ occurs at $s^4$, so freezing it introduces a local term of order $h^8$ for fixed $b$. Binary32 roundoff and interpolation also affect the result. [coefficients.py](../tools/coefficients.py) contains the rational coefficients, first-step expansion and inverse series, and checks 20 constants against the actual assembly.

## When roundoff can change the fate of a photon

Near $b_c$ a tiny slope error can grow exponentially. In the band $|b-b_c|\leq 0.04$, UMBRA tracks the small difference from a known critical solution. Substitution into the orbit equation verifies

$$
q=(2-\sqrt3)e^{-p},\qquad u_c=\frac23-\frac{4q}{(1+q)^2}.
$$

The assembly advances $q$ by one multiplication per step. It stores $b_c$ as the nearest float and a small residual, then computes $k-k_c=(b_c-b)kk_c$ before rounding can discard the small difference. Subtracting the two radial recurrences gives an update for $z=Y-Y_c$.

$$
\Delta^2 z=z(z+2Y_c+B)+(B-B_c)Y_c+(C-C_c).
$$

The solver stops after 192 steps, or three full turns. A step-limit result means that the integration ended before the ray reached either boundary. Nearly radial rays use a small-$b$ expansion of the horizon angle, $b+b^3/24+b^5/280$, including a zero sweep at the center.

## Crossings, color and the emission clock

Let $(d_x,d_y)$ be the unit direction of the pixel in the screen plane after undoing roll. For elevation $e$ above the thin disk, the crossing angles solve

$$
\sin(e)\cos(p)+d_y\cos(e)\sin(p)=0.
$$

After the first crossing, every subsequent one is exactly 32 steps later. The code interpolates the radius within the step and adds emission only when $3<r/R_s<18$. Crossing order counts **all** plane intersections from zero. A hit counts only intersections inside the luminous annulus. A ray that misses the material on its first pass can still contribute a higher-order image.

In the following equations $r$ is in units of $R_s$. For circular orbits the observed-to-emitted frequency ratio is

$$
g=\frac{\sqrt{1-1.5/r}}{1+b d_x\cos(e)/\sqrt{2r^3}}.
$$

The sign convention puts the approaching side toward negative $d_x$. A value above one indicates blueshift. The displayed colors, finite-lived plasma patterns, transparency and narrow highlight around the critical orbit are artistic choices.

The absolute propagation time from infinity diverges. To obtain a finite relative clock, write $r_*=r+\ln(r-1)$ and integrate

$$
J=\int_0^p\frac{dq}{k+|u'(q)|}.
$$

This is the travel time with the absolute tortoise-coordinate change removed. Each step contributes approximately $h^2/(hk+|\Delta u|)$. For an inward crossing the reported time is $J-r_*$. For an outward crossing it is $J+r_*-2r_*(r_{\min})$. A parabolic fit at the turn refines $r_{\min}$. The arbitrary common time origin allows negative values. The animation subtracts the relative light time before rotating each patch of gas.

## Reproduce the checks

From the repository root, use Python 3, Make and Node.js 18 or later.

```sh
make wasm
python3 tools/coefficients.py
node tests/orbits.mjs
node tests/orbits.mjs --sweep
```

The short run checks 70 rays plus the center. The extended run uses a fixed seed and includes 2,400 deliberately near-critical samples among 9,010 rays. It evaluates the first integral by double-precision quadrature. Hyperbolic substitutions remove the square-root singularity at the turn. This calculation is independent of the assembly recurrence. A further [RK4 test](../tests/check.mjs) integrates the second-order equation directly.

| Extended run | Observed result |
| --- | ---: |
| Endpoints and luminous crossing counts agreed | 9,010 / 9,010 |
| Rays hitting the disk | 4,139 |
| Rays hitting it more than once | 108 |
| Largest angular difference | 0.00001931 rad |
| Largest first-hit radius difference | 0.000532 $R_s$ |
| Largest first-hit time difference | 0.0162 $R_s/c$ |
| Largest first-hit frequency ratio difference | 0.0000105 |

These are measured sample differences, rounded up. The reference uses the same rounded impact parameter that the assembly receives. The checks do not bound errors for every possible pixel, validate the appearance of the plasma, or account for black-hole spin, disk thickness or radiative transfer.

For more on the geometry, see [Eric Bruneton, *Real-time High-Quality Rendering of Non-Rotating Black Holes*](https://arxiv.org/abs/2010.08735). UMBRA steps the trajectory for each pixel.
