# Two images of one star

[Open the atlas](https://noah-ing.github.io/umbra-asm/#sky) · [Catalog and licenses](../data/STAR-DATA.md) · [Projection](../web/lens.js)

Choose Betelgeuse, then turn the lens off. The orange marker sits on its catalog position. Switch it on again. Light now reaches a stationary observer by paths on opposite sides of a hypothetical black hole. **Align star** brings the two directions of arrival together into a ring. Drag a fraction of a degree to break the symmetry.

## What comes from a telescope

4,989 entries from the Bright Star Catalogue have a HIP identifier, color index and magnitude at most 6. Their coordinates stay fixed at J2000. Five additional field markers show the fainter targets. Their positions come from the Kepler and [TESS](pulse.md) product headers and the [published Hubble field](event.md). They have diamond markers and deliberately enlarged symbols. All of these stars are treated as distant sources, irrespective of their actual distances. The sky in the separate **Camera** instrument is procedural.

## Where the images go

The [assembly solver](../src/optics.s) starts at infinity. The observer in this experiment sits at a finite radius $R$ in units of the Schwarzschild radius. We need the part of an escaping ray's orbit between that observer and the source. For each impact parameter $b$ subtract the initial arc from the total angle returned by the solver.

$$
\Phi_R(b)=\Phi_\infty(b)-\int_0^{1/R}\frac{b~du}{\sqrt{1-b^2u^2(1-u)}}.
$$

Define $\beta=\pi-\Phi_R$ and the apparent angle from the axis $\theta$ by

$$
\sin\theta=\frac{b}{R}\sqrt{1-\frac{1}{R}}.
$$

The angle follows by projecting the photon's radial and transverse momentum onto the stationary observer's local frame. We sample 4,097 impact parameters, clustered logarithmically just outside $b_c=3\sqrt3/2$, and use a 64-panel Simpson integral for the removed arc. Invert the resulting monotonic table by binary search and interpolate in $\tan\theta$. On the focal plane, the radius is $f\tan\theta$. A and B solve for opposite signs of the source angle.

For a static observer at $R=30$, a background source on the axis gives a ring of radius **16.1825°**. The black-hole shadow has radius **4.8845°**. The two circles represent different physical quantities. The [independent check](../tests/lens.mjs) launches rays from the finite radius by direct fourth-order Runge–Kutta integration. Test it at three observer distances with `make wasm && node tests/lens.mjs`.

This is a thought experiment with a non-rotating hole. The atlas displays only the first two images. It limits the source field to the available direct-image table or 1.18 radians from the axis, whichever is smaller. It omits higher windings, stellar motion, occultation footprints and physical photometry. Star sizes, color, bloom, ring width and the visibility of faint secondary images are display choices.
