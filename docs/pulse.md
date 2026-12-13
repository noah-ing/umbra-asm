# Which way does time run?

[Open TESS](https://noah-ing.github.io/umbra-asm/#tess) · [Read the kernel](../src/pulse.s) · [Step through a pulse](trace.md) · [Try the nine-target test](nine.md)

Follow the first selected peak in the light of LP 310-34. In two minutes the measured flux goes from about 5% above the sector median to 59% above it. It reaches 67% at the next sample. The field takes much longer to fade.

Press **Reverse time**. The browser reflects the elapsed times, reverses the measurements and searches again. The best five windows stay in place relative to the star. The faster rise now looks like a faster fall. The star on screen is an [assembly illustration](sun.md). Its brightness responds to the measured flux. The telescope recorded the total light in an aperture and could not locate a flash on the stellar surface.

## From 16,552 samples to five windows

NASA's Transiting Exoplanet Survey Satellite observed the field of [LP 310-34](https://www.aanda.org/articles/aa/pdf/2025/03/aa52387-24.pdf) in sector 20. We used the two-minute SPOC product preserved in the authors' [research archive](https://github.com/pedromasb/flaring-MDwarfs/tree/aa8d44599809b63d2df871da5664368a5e59ea77/data/TESS). The [source record](../data/lp-310-34.json) includes the MAST address, processing release, units, observing times and hashes.

After filtering to finite, positive, unflagged corrected flux, take strict local maxima above the median. Look for pairs of measurements at equal offsets 2, 4, …, 24 minutes before and after the peak. Allow 12 seconds of deviation from that grid. Keep at least eight pairs, including those at 2 and 4 minutes. This leaves **4,545 windows**. Unpaired readings appear as hollow circles but stay out of both fits. We do not fill gaps.

At each maximum, try two profiles. The orange template grows exponentially with a two-minute time constant and fades with a ten-minute time constant. The blue template is its mirror. Those constants describe an illustrative model, chosen while studying this record. Real flares have a variety of shapes.

For a template $x$ and brightness $y$ in percentage points above the median, fit $b + ax$ with $a \geq 0$. Write $C$ for the centered cross product and $V$ for the centered template sum of squares. The reduction in squared error over a constant is

$$
G = \frac{\max(0,C)^2}{V}, \qquad
C = \sum (x_i-\bar x)(y_i-\bar y), \qquad
V = \sum (x_i-\bar x)^2 .
$$

Because the data are paired, reflecting a template leaves its mean and norm unchanged. The [359-byte x86-64 function](../src/pulse.s) therefore accumulates both fits in one loop. It adds the members of each pair together before adding to the running sums. Swapping the inputs swaps the outputs **bit for bit**. This exact symmetry is an implementation check.

Rank by the larger gain, regardless of direction. Pick up to five maxima more than 48 minutes apart. The percentages below divide the gain by the local sum of squared deviations from the mean. They measure explained variation, with no probability interpretation.

| Rank | Elapsed day | Center above median | Paired samples | Fast rise | Slow rise |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 18.46714 | 66.51% | 24 | 72.6% | 21.0% |
| 2 | 3.60153 | 67.81% | 24 | 49.1% | 37.8% |
| 3 | 25.83522 | 54.62% | 18 | 86.4% | 16.0% |
| 4 | 11.75315 | 14.49% | 22 | 0.2% | 33.2% |
| 5 | 9.81561 | 12.77% | 24 | 64.7% | 2.3% |

Peak 4 disagrees. A larger flash just before that local maximum makes a single pulse a poor description. A high rank does not confirm a flare. The product's CROWDSAP estimate is 0.743. Other stars contribute light, and the background and instrumental trends can change. The [CSV](../data/lp-310-34.csv) retains aperture flux, background and image centroids for follow-up. Only time and corrected flux enter the scanner.

## Try to break it

The [whole-record test](../tests/arrow.mjs) varies the rise time from one to four minutes and the decay time across 6, 10, 14 and 18 minutes. The top three centers stay the same as a set and the majority still favors a faster rise for all 16 choices. Two directions of the same data are one observation.

We also hid a simulated pulse at 64 randomly chosen sites, using real time gaps but synthetic white Gaussian noise. Each trial uses 1,024 consecutive **retained** timestamps. The injected profile has a Gaussian rise and a two-component exponential tail. A match must be within 4.1 minutes of the selected time. Each row uses the same noise and sites.

| Injected height in noise standard deviations | Found in five | Ranked first |
| ---: | ---: | ---: |
| 0 | 1 / 64 | 1 / 64 |
| 2 | 42 / 64 | 24 / 64 |
| 4 | 62 / 64 | 62 / 64 |
| 8 | 64 / 64 | 64 / 64 |
| 16 | 63 / 64 | 63 / 64 |

Why a miss at 16? A sample is missing four minutes before the injected maximum at day 16.1115572. The coverage rule rejects that center. With a weaker injection, noise shifts the apparent maximum onto a nearby eligible sample. These figures describe this simulation only. They cannot establish completeness in real stellar noise.

## Run the code

Python 3.9+, GNU Make and Node 18+ are enough for the browser kernel and CLI. The first two Python commands below download the optional original data to local build directories, about 20 MB in total.

```sh
make wasm
python3 tools/tess.py --download --fits build/raw --out build/extracts
python3 tools/tess_sample.py --download --fits build/nine
cmp data/lp-310-34.csv build/extracts/lp-310-34.csv
node tests/tess.mjs build/raw/tess*461654150-0165-s_lc.fits
node tests/arrow.mjs
node tools/pulse.mjs build/nine/*.fits > build/forward.jsonl
node tools/pulse.mjs --reverse build/nine/*.fits > build/reversed.jsonl
```

Each [CLI](../tools/pulse.mjs) line includes the source path, SHA-256 and the five peak dates. BTJD is the barycentric Julian date in TDB minus 2,457,000. The absolute dates are restored after the search. See [the reader](fits.md) for supported files. For the [native comparison](../tests/pulse.mjs), use x86-64 Linux with GNU binutils and run `make check`. The native and browser builds give identical output on 11,138 evaluations, including synthetic pulses and reversals.

The TESS mission is funded by NASA's Science Mission Directorate. Data products come from NASA Ames SPOC via MAST, with the preserved versions credited above and in the [nine-file manifest](../data/tess-sample.json). [Data-use information](https://registry.opendata.aws/mast-tess/).
