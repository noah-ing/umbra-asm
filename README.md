# UMBRA

A black hole in 5,112 bytes of Linux executable. The JPEG below takes about 96 times as much space.

[**Open the camera**](https://noah-ing.github.io/umbra-asm/) · [Read the assembly](src/optics.s) · [Follow the math](docs/optics.md)

[![UMBRA rendering of a golden accretion disk, its far side bent above and below the black hole](art/first-light.jpg)](https://noah-ing.github.io/umbra-asm/)

Tap the black center. Then tap the bright arc above it. The first ray falls in. The second can see the far side of the disk.

Try **Trace a near-critical ray**. At the default settings this one sweeps about 682° before it gets out. The little orbit plot comes from stopping the same assembly routine at successive steps.

## One camera, two builds

Every pixel starts in [optics.s](src/optics.s). It integrates a Schwarzschild light path, checks where it crosses the disk and samples a procedural sky if it escapes. The filaments, stars, color and glow all come from arithmetic. There are no input images, GPU shaders or math libraries.

- **Linux x86-64** uses GNU `as` and `ld`. The small [driver](src/main.s) writes one scanline at a time to standard output. The only system calls are `write` and `exit`.
- **Browser** uses a [small translator](tools/lift.py) that reads the same Intel-syntax source and emits WebAssembly. JavaScript handles the camera, worker pool and display. [The whole viewer](docs/index.html) is one file you can save and open offline.

The size above is the complete stripped ELF from GNU binutils 2.44. The WebAssembly module is 4,469 bytes. The page and its controls are separate from those measurements.

## Make a photograph

From an x86-64 Linux machine with GNU Make and binutils, or a suitable WSL installation, run

```sh
make native
./build/umbra 1920 1200 > first.ppm
./build/umbra 2560 1600 7.25 38 -22 0.85 > second.ppm
```

The output is binary PPM. If you have ImageMagick, `magick first.ppm first.png` converts it to PNG.

| Argument in order | Default | Range |
| --- | ---: | ---: |
| Width, height in pixels | 1440, 900 | 1–8192 each |
| Animation time in seconds | 0 | 0–3600 |
| Elevation above the disk | 12° | 1°–89° |
| Camera roll | −9° | −180°–180° |
| Zoom | 1× | 0.2×–5× |

Use either no arguments or both dimensions followed by any prefix of the remaining settings.

## Take it apart

```sh
make web       # Python 3.9+ and Make, including on macOS or ARM
make check     # both builds and Node.js 18+ on x86-64 Linux
make film      # native build, Python and FFmpeg with libx264
```

`make web` regenerates `docs/index.html`. Edit [the template](web/scope.html) or the assembly and rebuild. The translator supports only the instructions and control flow used here. It does not emulate a PC.

[The tests](tests/check.mjs) compare 188,724 rendered pixels across six native and WebAssembly frames, byte for byte. A separate double-precision Runge–Kutta solver checks 48 rays for their endpoints, disk crossings and angles. `make film` renders a 14-second flyby to `build/UMBRA-01.mp4`.

This is an idealized, non-spinning black hole. The ray equation comes from general relativity. The light, color, turbulence and choice of camera are artistic. [Model notes and limits](docs/optics.md) explain what the numbers mean.
