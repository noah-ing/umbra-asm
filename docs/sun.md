# The star in Two Predictions

Kepler measured changes in the combined light of a star and its planets. The star on screen is an illustration. Its active regions, granulation, color and edge emission were invented for the film. None of those details enters the [prediction test](recovery.md).

[The plate renderer](../src/sun.s) is a self-contained Linux x86-64 assembly program. From the repository root, with GNU binutils, run

```sh
mkdir -p build
as --64 -o build/sun.o src/sun.s
ld -s -z noexecstack -o build/sun build/sun.o
build/sun > build/sun.ppm
python3 tests/sun.py build/sun.ppm
```

The full image has 3,072 × 3,072 RGB pixels. Measured from the top left edge, pixel centers sit at half integers and the disk center is (1536, 1536). The photosphere radius is 1,360 pixels. Faint emission outside the disk fades to black before the 24-pixel outer border.

## Following a sample into the star

Four subpixel samples establish the intensity of each pixel. For projected distance $r$ and stellar radius $R$, the cosine of the viewing angle is $\mu=\sqrt{1-(r/R)^2}$. A linear term in $\mu$ darkens the limb. Multiplying both centered image coordinates by $\sqrt{2/(1+\mu)}$ puts the sample on a Lambert azimuthal equal-area map. This lets the granular texture foreshorten toward the edge.

Two fields of jittered sites make the surface. The difference between the two smallest squared distances goes to zero along a cell boundary. At the fine scale that boundary darkens into a lane between rising cells. On the coarser, distorted map the same construction brightens a network of filaments. Small groups of dark spots each have a cooler core and a ring of radial streaks. Beyond the limb, noise sampled along tilted arch families supplies the prominences.

The program uses scalar and packed SSE2 arithmetic, a seeded lattice, one row buffer and two Linux system calls. The reference binary PPM has 28,311,569 bytes. Its SHA-256 is `80fc1bc4d1fcb4af3b0b837634772f09cbc36db3bfe96308e7304ebad7c62a02`.
