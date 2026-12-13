# UMBRA

A black hole in **7,784 bytes**. A planet finder in **3,720**. Both are Linux executables written in x86-64 assembly.

[**Open the observatory**](https://noah-ing.github.io/umbra-asm/) · [**Run the Kepler experiment**](https://noah-ing.github.io/umbra-asm/#prediction) · [**Step through the assembly**](https://noah-ing.github.io/umbra-asm/#trace) · [Download the offline edition](https://noah-ing.github.io/umbra-asm/UMBRA-02.zip)

[![A hot disk around a black hole, its far side curved above and below the shadow. Rendered in assembly.](art/first-light.jpg)](https://noah-ing.github.io/umbra-asm/)

Pick a pixel. The little plot on the right traces its photon back from the camera. Try **Follow a near-critical ray**. It turns about 682 degrees before escaping.

[**Watch Five Transits**](https://noah-ing.github.io/umbra-asm/five-transits.mp4) with sound, or press **Five Transits** in the camera to fly the same path live. Every bell marks a dip that Kepler measured as a planet crossed the face of HAT-P-7. The camera is a simulation. The [music](docs/score.md) is a separate assembly program.

## The eclipse that came 114 minutes late

The flare search kept picking the same part of a binary star’s orbit. So we tried timing the eclipse. A [260-byte function](src/contact.s) marks where the light drops below one level and comes back up. Halfway between the two marks is our estimate of the center.

The printed equations for AA Doradus predict **both eclipses about 114 minutes early**. That offset shows up in 183 older primary timings, too. Keep the periods fixed and try shifting both starting dates by 2,650 days. The TESS medians fall within a second of zero. The data allow several close alternatives. [Here’s what we can establish](docs/clocks.md).

[![Two Clocks. A blue star, the measured eclipse, a trial date and two aligned dips.](art/two-clocks.jpg)](https://noah-ing.github.io/umbra-asm/two-clocks.mp4)

[**Watch Two Clocks**](https://noah-ing.github.io/umbra-asm/two-clocks.mp4) · 40 seconds, portrait. The opening bells play the time difference. At 24 seconds they strike together.

[**Test the clocks**](https://noah-ing.github.io/umbra-asm/#timing) · Switch to the shallow eclipse, search 400 dates, or see how well a fit to the first 36 primary eclipses predicts the next 44 after a gap.

### Five seconds in two-minute data

[Pick any of 78 orbits.](https://noah-ing.github.io/umbra-asm/#delay) Take the midpoint between two deep eclipses. The shallow eclipse comes **4.95 seconds later on average**. The telescope only sampled once every 120 seconds, but it caught a slightly different part of the dip on each pass.

A [282-byte assembly routine](src/blocks.s) resamples the measurements 8,000 times in one 64 KiB WebAssembly page. Try changing the block length. A [different fit](tools/foldlag.py) to the same record gives 5.22 seconds. This is consistent with the published light travel time signal. [See what can shift the estimate.](docs/delay.md)

## One dip that didn’t repeat

The deepest dip in a 33-day record of Kepler-10 happens once. A search for repetition picks up a much smaller signal every 20 hours.

So mask that signal. Train an isolation forest on the remaining measurements. Its highest-ranked event is the lone deep dip. Run the same search on another quarter over a year later. Its two highest-ranked events are 45.26 days apart.

Together those three events suggest a period of **45.289 days**. The [prediction commit](https://github.com/noah-ing/umbra-asm/blob/31b53d02efbf2532fef81b8fdd2de7b465ec1651/docs/prediction.md) fixes two test windows before checking the brightness readings from a third quarter. Both five-hour windows came back dimmer, by **338 and 374 parts per million**.

[Try the half-period alternative, then reveal Q2.](https://noah-ing.github.io/umbra-asm/#prediction) This is a recovery of the known planet Kepler-10 c. The [full result](docs/recovery.md) covers the assumptions, missing samples, data sources and limitations of this archival test.

[![Four frames from Two Predictions, from the first dip to both test windows](art/two-predictions.jpg)](https://noah-ing.github.io/umbra-asm/two-predictions.mp4)

[**Watch Two Predictions**](https://noah-ing.github.io/umbra-asm/two-predictions.mp4) · 48 seconds, portrait, with sound. The points are Kepler measurements. A [10,496-byte assembly program](src/sun.s) draws the star. The five measured drops set the volume of the bells.

## Which way does time run?

[Play the light of LP 310-34 backwards](https://noah-ing.github.io/umbra-asm/#tess). One **359-byte assembly function** fits a fast rise and a slow fade, then the same curve in reverse. Both fits share a loop. Four of five events point in one direction. Pick the fourth to see where the model gets confused.

[Step through the assembly](https://noah-ing.github.io/umbra-asm/#trace). At instruction 27, two actual telescope readings have just contributed to `xmm5`. The browser records every step. The [Linux test](docs/trace.md) checks all 346,500 scalar register values across 55 fits.

[**Can you beat the code?**](https://noah-ing.github.io/umbra-asm/#nine) We fixed the rules in Git and ran the test on nine more stars. The program got five right. [See every call](docs/nine.md) or [scan your own two-minute TESS files](docs/pulse.md).

One correct answer was particularly interesting. All five peaks came from nearly the same phase of an eclipsing binary. [Remove those five orbits](https://noah-ing.github.io/umbra-asm/#binary) and the other 77 still show the same rise.

That pattern led to the [first timing check](docs/timing.md). Reproduce it with `python3 tests/timing.py`, then run `python3 tests/contact.py` for the two-edge measurement.

## Five instruments

| Instrument | Try this | Under the hood |
| --- | --- | --- |
| [Camera](https://noah-ing.github.io/umbra-asm/#camera) | Separate direct light from later images of the disk. | [Schwarzschild solver](docs/optics.md) |
| [Star atlas](https://noah-ing.github.io/umbra-asm/#sky) | Align Betelgeuse with a simulated lens. Watch its two images meet in a ring. | [4,989 real catalog stars](docs/atlas.md) |
| [Kepler](https://noah-ing.github.io/umbra-asm/#kepler) | Search two stars, [stack 14 transits](https://noah-ing.github.io/umbra-asm/#kepler-90i) at published times or [open a FITS file](https://noah-ing.github.io/umbra-asm/#open). | [Box search](docs/transits.md) and [isolation forest](docs/outliers.md) |
| [Hubble](https://noah-ing.github.io/umbra-asm/#hubble) | Compare visits 1 and 3. The star fades as its apparent displacement grows. | [An 11-year microlensing record](docs/event.md) |
| [TESS](https://noah-ing.github.io/umbra-asm/#tess) | Reverse time, follow a flash, or open a two-minute TESS record. | [Paired pulse fits](docs/pulse.md) |

Anyone can use the UMBRA software for free. The browser edition runs on the device. To use it without a connection, unzip the [offline edition](https://noah-ing.github.io/umbra-asm/UMBRA-02.zip) and open the HTML file. It includes the observations, assembly kernels and soundtrack. On a phone, the hosted version is easiest.

## Build the instruments

On x86-64 Linux with GNU Make and binutils, including suitable WSL installations, run

```sh
make native
./build/umbra 1920 1200 10 14 -15 1 > first.ppm
./build/survey < data/kepler-10.csv
./build/score > score.s16le
./build/sun > star.ppm
```

All four programs are freestanding. The [camera](src/main.s) and the [stellar renderer](docs/sun.md) write P6 PPM, the [scanner](docs/survey.md) writes JSON and the [synthesizer](src/score.s) writes 48 kHz signed 16-bit little-endian stereo PCM. Use `magick first.ppm first.png` to convert the picture with ImageMagick.

The camera takes width and height, followed by as many of the optional arguments as you want. With no arguments it renders the default view.

| Argument in order | Default | Range |
| --- | ---: | ---: |
| Width and height | 1440 × 900 | 1–8192 each |
| Time, seconds | 0 | 0–3600 |
| Elevation | 12° | 1°–89° |
| Roll | −9° | −180°–180° |
| Zoom | 1× | 0.2×–5× |
| X and Y framing | 0, 0 | −4 to 4 half-heights, right and up |

### Browser and batch mode

Use Make and Python 3.9+ on any architecture. For batch jobs add Node 18+. No package install is required.

```sh
make web offline
node tools/batch.mjs data/kepler-10.csv data/hat-p-7.csv > runs.jsonl
node tests/clock.mjs kepler-10-q2
```

[The translator](tools/lift.py) reads a small subset of GNU Intel-syntax assembly. It emits WebAssembly for [photon transport](src/optics.s), the [period search](src/transit.s), [tree traversal](src/forest.s), [pulse fitting](src/pulse.s), [eclipse timing](src/contact.s) and [block resampling](src/blocks.s). JavaScript handles the instruments, file parsing, search schedule, tree training and plotting. The browser plays an AAC recording of the assembly score. [Input formats](docs/input.md) · [Batch runner](docs/batch.md)

### Verify it or render the films

```sh
make check    # Linux x86-64, GNU tools, Python and Node
make sweep    # add 9,010 reference rays and 32 forest seeds per target
make preview  # 960 × 480, FFmpeg with libx264 and AAC
make film     # 1920 × 960
make master   # 3840 × 1920, four rays per output pixel
```

The 48-second master traces **33,973,862,400 rays**. It takes a while. [The renderer](tools/cinema.py) saves completed three-second reels under a hash of the executable and camera script. Rerun the same command to resume. The final movie is in `build/UMBRA-master.mp4`.

For the portrait films, follow the [build notes](docs/films.md) and run `make replay` or `make clocks`. Only the optional portrait compositors need a Node package and local fonts.

Tests compare 364,662 native and browser pixels, 28,583 trial fits and 9,661 anomaly windows. Independent orbit checks use both Runge–Kutta integration and quadrature. The two executable sizes at the top are complete stripped ELF files from GNU binutils 2.44. The pulse, eclipse and resampling sizes count the instructions in each function. The input data, viewer, score and images are separate.

The camera models a thin disk around a non-spinning black hole. The emission colors, gas texture and procedural background are artistic. Kepler, TESS and Hubble measurements are credited in the linked methods. [Catalog sources and license notices](data/STAR-DATA.md) · [Original 5,112-byte version](https://github.com/noah-ing/umbra-asm/tree/3775bb605aae78a5d573669cc5d9de9674d0cfd9)
