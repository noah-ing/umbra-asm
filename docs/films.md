# Three films

Five Transits and Two Predictions run 48 seconds each. Two Clocks runs 40. Every second contains 24 frames and 48,000 stereo samples. The first two films share a [freestanding synthesizer](../src/score.s). Two Clocks has its [own instrument](../src/chime.s).

## Five Transits

[Watch the film](https://noah-ing.github.io/umbra-asm/five-transits.mp4) · [Fly the camera](https://noah-ing.github.io/umbra-asm/#film) · [Inspect the data behind the bells](https://noah-ing.github.io/umbra-asm/#hat-p-7)

Kepler saw HAT-P-7 dim five times during the short record used here. Those times govern the **sound**. The image is an independent illustration of a disk around a non-rotating black hole.

Each frame starts with a new call to the native program. [Twelve camera keys](../tools/cinema.py) set an unbroken path through elevation, roll, magnification and framing. Piecewise cubic interpolation matches the velocity on either side of every key. The browser uses the same keys. To keep playback interactive it varies the rendering resolution with frame time.

On x86-64 Linux with GNU Make, binutils, Python 3.9+ and FFmpeg with libx264 and AAC, use one of the following.

| Command | Picture | Ray samples per frame | Output in `build/` |
| --- | --- | ---: | --- |
| `make preview` | 960 × 480 | 460,800 | `UMBRA-preview.mp4` |
| `make film` | 1920 × 960 | 1,843,200 | `UMBRA-film.mp4` |
| `make master` | 3840 × 1920 | 29,491,200 | `UMBRA-master.mp4` |

The linked 1024 × 512 film is a smaller copy of the 3840 × 1920 master with the stereo score. It uses H.264 video and AAC audio. The camera can also fly the path without downloading the movie.

The large print starts at 7680 × 3840 and uses a Lanczos filter before encoding. Each of the 1,152 frames has its own emission times for the gas seen by different rays. There are no input photographs. Keep the reel directory if interrupted. A completed three-second reel is reused only under its original executable and camera-script hash.

## Two Predictions

[Watch the portrait short](https://noah-ing.github.io/umbra-asm/two-predictions.mp4) · [Repeat the test](https://noah-ing.github.io/umbra-asm/#prediction) · [Read the results](recovery.md)

The plots use the numerical light curves, the frozen windows and the same search kernels as the page. Stars in the backdrop come from a field centered on Kepler-10. A separate [assembly renderer](sun.md) makes the illustrated stellar disk. Its spots and prominences are invented. Orbital positions, apparent sizes and movie time are illustrative. The star was unresolved in these measurements.

The [portrait compositor](../tools/replay.cjs) uses Node.js, Canvas and two local fonts, **Liberation Sans** and **DejaVu Sans Mono**. Only the two portrait films need this Node package. From the repository root on x86-64 Linux, run

```sh
npm install --no-save --no-package-lock @napi-rs/canvas@0.1.100
make replay
```

The output is `build/UMBRA-10.mp4`, 1080 × 1920 at 24 frames per second. For stills at selected seconds, use `node tools/replay.cjs 2 10 17 23 30 35 40 44`. It writes PNG files under `build/`. Font and codec versions can change the encoded files. The tests check the raw stellar plate and both PCM streams before compression.

### Reading the film

| Time | What happens |
| --- | --- |
| 0–5 s | The illustrated planet crosses a stellar photosphere. |
| 5–12 s | Quarter 1 shows the lone deep dip at day 7.17. |
| 12–19 s | A new isolation forest on quarter 6 finds two dips 45.26 days apart. |
| 19–26 s | Treating that pair as consecutive fits ten orbits across the full span. |
| 26–32 s | Two predicted times are fixed in Kepler days, or BKJD. |
| 32–42 s | The unshifted windows in quarter 2 show drops of 338 and 374 parts per million. |
| 42–48 s | The closing illustration names the known planet Kepler-10 c. |

The depth of each fixed window controls the gain of one bell. [Score notes](score.md) give the times and gains, including the two quarter 2 events. [The verification](../tests/replay.mjs) mutes each of those bells in a separate build and checks that the waveform up to that instant stays unchanged.

## Two Clocks

[Watch the film](https://noah-ing.github.io/umbra-asm/two-clocks.mp4) · [Check the clocks](https://noah-ing.github.io/umbra-asm/#timing) · [Timing notebook](clocks.md)

The primary eclipse of AA Doradus arrives 114.37 minutes later than the printed prediction, taking the median over 80 centers. Compress an orbit into eight seconds and the delay becomes **116,612 stereo frames**. The first pair of bells in [chime.s](../src/chime.s) sound that far apart. Transposing the orbital frequency up 23 octaves gives a pitch of 371.226 Hz.

| First bell | Gap to the second | Picture |
| --- | ---: | --- |
| 1 s | 2.4294 s | The illustrated companion crosses the star. |
| 9 s | 1.2147 s | Blue dots trace the measured drop in light. |
| 17 s | 0.1518 s | Two hands close the gap on a dial. |
| 24 s | 0 s | Both clocks use the same whole-day shift. |

The last three gaps are musical choices. The clocks do not physically converge. The [stereo synthesizer](../src/chime.s) uses groups of four resonators and eight delay lines. [The test](../tests/chime.py) recomputes the first interval from the light curve and checks all eight start times in the assembled score.

The [compositor](../tools/late.cjs) uses the assembly stellar plate with a blue-white palette. The surface, orbital geometry and backdrop are illustrative. The charts use the actual sector 11 measurements and the same timing module as the browser. The film's second chart changes the vertical scale between eclipses so the much smaller secondary dip is visible.

With the fonts and Canvas package from the preceding section installed, run `make clocks`. The output is `build/UMBRA-13.mp4`, 1080 × 1920 with 960 frames. To review individual scenes, run `node tools/late.cjs 3.5 14 18 27 36`. The web copy is 720 × 1280.
