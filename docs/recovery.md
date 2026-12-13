# Two predictions for Kepler-10

[Run the experiment](https://noah-ing.github.io/umbra-asm/#prediction) · [See the fixed predictions](https://github.com/noah-ing/umbra-asm/blob/31b53d02efbf2532fef81b8fdd2de7b465ec1651/docs/prediction.md) · [Read the clock](../web/clock.js)

**Two five-hour windows, two dips.** The code estimated a 45.289-day period from three events in two Kepler observing quarters. It predicted two other dips in a third quarter. The measured drops were **338 and 374 parts per million**.

This is a retrospective recovery of [Kepler-10 c](https://science.nasa.gov/exoplanet-catalog/kepler-10-c/), announced in 2011. We knew the system and its approximate period when we chose the records. No catalog period, epoch or star name enters the numerical search. Q2 sits chronologically between the two records used to fit the clock. It was held out of the analysis, including the choice of prediction times and scoring rule.

## Run it again

From a fresh checkout, use Python 3.9+, Make and Node.js 18+.

```sh
make wasm
node tests/clock.mjs                   # infer from Q1 + Q6
node tests/clock.mjs kepler-10-q2      # read Q2 after fitting
node tests/recovery.mjs                # separate window implementation
```

The [first commit](https://github.com/noah-ing/umbra-asm/commit/31b53d02efbf2532fef81b8fdd2de7b465ec1651) contains the prediction document, inference procedure and test code, with no Q2 light curve. Its file and coverage were known at that point. Its brightness samples were scored afterward. The browser includes all three quarters so the replay works offline. Only the Q1 and Q6 pairs go to the fitting worker. The separate reveal step applies the frozen model to Q2.

## The two signals

A periodic search on Q1 returns the short orbit of planet b. But the biggest drop happens just once. Each quarter gets a fresh [box search](transits.md) and a separate [128-tree isolation forest](outliers.md) after masking the dominant short-period signal. Neither forest sees the other’s ranking.

| Measurement | Quarter 1 | Quarter 6 |
| --- | ---: | ---: |
| Input readings | 1,432 | 3,805 |
| Short period, days | 0.837456 | 0.837494 |
| Windows scored | 2,857 | 7,164 |
| Strongest dip, BKJD | 138.68471 | 591.57607 |
| Second strongest, BKJD | 157.13672 | 546.31540 |

Use the highest-ranked dip from Q1 and the top two from Q6. The latter are 45.26068 days apart. If they are consecutive, the full span of 452.89136 days corresponds to ten cycles. Divide the span by ten, without tuning the dates against the held-out record.

A shorter period could put transits at the same times. Half the inferred period would also require three extra events in well-sampled intervals. Measured drops there are +6, −35 and −2 ppm. A negative drop means brightening. One-third of the period predicts five extra events, all brighter than the local reference. These checks challenge specific aliases. They cannot rule out all ways to explain a light curve.

## What the held-out file showed

BKJD is BJD in TDB minus 2,454,833 days. For each frozen prediction, compare the central five-hour mean with the average of the two adjacent five-hour means. Keep every retained point, including any light from the short-period signal. Do not slide the center. A window needs five central measurements and three on either side.

| Prediction | Center, BKJD | Samples before / inside / after | Drop | Comparison windows at least as deep |
| --- | ---: | ---: | ---: | ---: |
| 1 | 183.973848 | 5 / 7 / 8 | 338.23 ppm | 5 of 3,260 |
| 2 | 229.262984 | 10 / 10 / 11 | 374.35 ppm | 1 of 3,260 |

The comparison places a window at each eligible Q2 sample time. Predicted centers need not coincide with any sample. Neighboring windows share data and the record contains correlated variability. The counts describe ranks. Multiplying their fractions would give a misleading false-alarm estimate. A periodic dip by itself does not establish a planet’s nature. Independent observations, instrument checks and astrophysical validation matter.

## How much does one reading matter?

After the reveal we ran the [sensitivity checks](../tests/robustness.mjs) below. They reuse the search and tree kernels with separate code for reading the files, estimating the period and measuring the dips.

The original FITS precision shifts two fitted centers one 29-minute sample earlier. A nearby short-period trial wins a near tie and changes the mask. The refit gives **45.291 days** and **310 and 388 ppm**. The comparison counts stay at 5 and 1. With the original clock held fixed, retaining full precision in Q2 alone changes each drop by less than 0.00013 ppm.

We also shifted each fitted center by a single cadence in either direction and repeated the search after removing one central reading at a time. That makes 6 shifts and 31 omissions on the CSV and 6 shifts and 36 omissions on the FITS files. The FITS refit puts a wider window on one of the training events. In all 79 checks, both predicted windows retained enough measurements, and at most 8 of 3,260 comparison windows were as deep. These local perturbations do not give formal error bars. They also share most of their observations with the original test.

Use `node tests/robustness.mjs --omit` for the CSV tests. After fetching the three files below, `node tests/robustness.mjs build/raw --omit` adds the FITS tests.

## Data trail

NASA Ames supplied the Kepler mission data via MAST. NASA’s Science Mission Directorate funded the mission. Each metadata record includes the source links, processing choices and hashes of both the input file and the reduced CSV.

- [Q1](../data/kepler-10.json) and [Q6](../data/kepler-10-q6.json) use mission DR25 light curves with quality flag zero, finite times and positive finite PDCSAP flux. Divide by the median retained flux. [HAT-P-7](../data/hat-p-7.json) is a separate example.
- [Q2](../data/kepler-10-q2.json) uses a public Lightkurve 2.6.0 re-export of NASA measurements. The export’s default filtering precedes the quality-zero selection. Its separate DATE-OBS field double-counts the time offset. We use the numerical TIME column in BKJD. The export’s checksum and conversion were checked. Direct equality with the original MAST Q2 file remains unverified. The [reader](../tools/holdout.py) includes an optional `--check-mast` comparison.

The included extracts suffice for all tests. To verify their generation against pinned upstream bytes in a separate directory, run

```sh
python3 tools/kepler.py --download --fits build/raw --out build/extracts
python3 tools/extended.py --download --fits build/raw --out build/extracts
python3 tools/holdout.py --download --fits build/raw --out build/extracts
for file in kepler-10 kepler-10-q6 kepler-10-q2; do
  cmp "data/$file.csv" "build/extracts/$file.csv"
done
```
