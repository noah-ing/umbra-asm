# Five Transits

One bright bell for every time HAT-P-7 b passed in front of its star during the Kepler observations used here. The five bells tell time. A second use of the measurements sets the tuning of the entire score.

## From a light curve to music

The measured centers of five dips in the star’s brightness define the strikes. These times are relative to the first binned sample from the Kepler Q0 short-cadence file `kplr010666592-2009131110544_slc.fits` for KIC 10666592. Each center was estimated using the flux deficit below the baseline as a weight for samples with normalized flux below 0.997. The quoted digits preserve the inputs to the score. They do not describe the uncertainty of a physical transit time.

The first 44 seconds of music cover the 9.72333837-day baseline. Each starting frame is the nearest integer to $t_i \times 44 \times 48000 / 9.72333837$. Four seconds remain for the final chord to fade.

| Center in days | Stereo frame | Strike in seconds | Harmonic | Pitch in Hz |
| ---: | ---: | ---: | ---: | ---: |
| 0.827992 | 179,848 | 3.747 | 6 | 528.41 |
| 3.032784 | 658,749 | 13.724 | 8 | 704.55 |
| 5.237957 | 1,137,733 | 23.703 | 6 | 528.41 |
| 7.442006 | 1,616,473 | 33.677 | 9 | 792.62 |
| 9.647793 | 2,095,591 | 43.658 | 4 | 352.27 |

Fit a line to the five centers against transit number 0 through 4. Its slope $P$ is 2.2048824 days per orbit. Convert to cycles per second, then raise that frequency by 24 octaves.

$$
f_0 = \frac{2^{24}}{86400 P} \approx 88.068525\ \mathrm{Hz}.
$$

That frequency takes the place of F2. The five bells use integer multiples of it. The other instruments use equal temperament around the same tuning reference. This sonification compresses the observation times and transposes the orbital frequency independently. The tempo, harmonies, instrumentation and choice of bell harmonics are artistic decisions.

## Inside the synthesizer

The [assembly score](../src/score.s) contains the music and all the code that makes it audible. There are 174 note events in 16 bars at 80 beats per minute. Four coupled quadrature oscillators run together in each group of SSE lanes. Each of the 2,412 partials has its own frequency ratio, stereo level and decay. Small differences in pitch create beating, with slow vibrato in the sustained strings. Two filtered noise streams provide the changing air sound.

The mix passes through a stereo delay, three all-pass diffusers and an eight-line reverb. Each reflection subtracts a quarter of the sum of the eight delay outputs from every line. This Householder reflection preserves energy before the loss filters attenuate each return. The final stage applies a soft knee and a smooth fade, then converts the stereo signal to signed 16-bit PCM.

## Render it again

On Linux x86-64, from the repository root, run

```sh
mkdir -p build
as --64 -o build/score.o src/score.s
ld -s -z noexecstack -o build/score build/score.o
build/score > build/score.s16le
sha256sum build/score.s16le
```

The synthesizer writes 2,304,000 stereo frames at 48 kHz, exactly 9,216,000 bytes. The reference SHA-256 is `f123581bc64b389c8cca3b66d35f73c9b07ff9347f8a659da6079c881a1f7229`.

FFmpeg can put the raw sound in a lossless FLAC container.

```sh
ffmpeg -f s16le -ar 48000 -ac 2 -i build/score.s16le -c:a flac build/five-transits.flac
```

## Two Predictions

At 21 seconds, ten wooden taps count the ten orbits separating the first and last events used to set the [Kepler-10 clock](prediction.md). Each tap has a higher reply. The music then leaves space for two more events, both in the quarter set aside for testing.

The [alternate score](../src/replay.inc) tunes every note to the period calculated from Q1 and Q6. Raise one cycle per 45.28913603336 days by 28 octaves to get 68.601261 Hz. The other pitches are simple ratios of this frequency. The film sets the timing of five bell strikes, in the order the results appear on screen. The depth in each fixed five-hour window sets the gain of the corresponding strike before panning and mixing. The gain is the rounded depth in parts per million divided by 5,625.

| Film time | Quarter | Cycle | Depth in ppm | Pitch in Hz |
| ---: | --- | ---: | ---: | ---: |
| 7 s | Q1 | 0 | 405 | 548.81 |
| 14 s | Q6 | 9 | 358 | 411.61 |
| 16 s | Q6 | 10 | 366 | 548.81 |
| 34 s | Q2 | 1 | 338 | 411.61 |
| 38 s | Q2 | 2 | 374 | 548.81 |

To render the second track and verify both scores, first build *Five Transits* as above. Then run

```sh
as --64 --defsym REPLAY=1 -I src -o build/replay.o src/score.s
ld -s -z noexecstack -o build/replay build/replay.o
build/replay > build/replay.s16le
node tests/replay.mjs
```

The [test](../tests/replay.mjs) recomputes the depths from the shipped photometry. It also rebuilds the music with each Q2 depth set to zero in turn. Every preceding sample must remain byte-for-byte identical, and the waveform must change within five milliseconds of the corresponding strike.

The SHA-256 for the second track is `67744255428b32afd7b530e5ecdf298d13033836f84795cfd1e89e74bb854d61`.
