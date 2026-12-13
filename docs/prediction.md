# Kepler-10 · two windows to check

This is an archival exercise on a known system. We know the published orbit is about 45 days. The period and epoch below come entirely from the Kepler Q1 and Q6 samples. The Q2 file is available, and its time coverage is known. This record fixes the calculation before inspecting its flux.

## What the search found

Run the following from the repository root with Python 3.9+ and Node 18+.

```sh
python3 tools/arena.py src/transit.s build/transit.wasm
python3 tools/arena.py src/forest.s build/forest.wasm
node tests/clock.mjs
```

Times use BKJD, the Kepler convention of subtracting 2,454,833 from barycentric Julian days in TDB. Each quarter gets its own periodic fit and its own isolation forest with seed 2026. The [search](../web/transit.js) removes the best short-period signal before [ranking residual windows](../web/forest.js). Use the highest-ranked dip in Q1 and the two highest in Q6.

| Observation | Center, BKJD | Window |
| --- | ---: | ---: |
| Q1 rank 1 | 138.6847119008 | 5 h |
| Q6 rank 2 | 546.3153952244 | 5 h |
| Q6 rank 1 | 591.5760722344 | 5 h |

Call these times A, B and C. Suppose B and C are consecutive. Then the nearest integer to (C − A) / (C − B) is ten. Set the epoch to A and the period to (C − A) / 10, or **45.28913603336 days**. The middle event falls about 41 minutes later than this clock predicts. The digits preserve the calculation. The sampling interval is about 29 minutes.

Half that period predicts three more covered events in Q1 and Q6. With the same five-hour window their measured drops are 6, −35 and −2 ppm. The three original predictions yield 405, 358 and 366 ppm. This comparison disfavors the half period. It cannot exclude every competing explanation.

## Fixed test

The [clock](../web/clock.js) predicts two windows within the timing range of the Q2 export.

| Cycle | Center, BKJD | Start, BKJD | End, BKJD |
| --- | ---: | ---: | ---: |
| 1 | **183.973848** | 183.869681 | 184.078015 |
| 2 | **229.262984** | 229.158817 | 229.367151 |

Use the first event’s five-hour duration. Do not recenter, optimize the width or exclude another signal in the test light curve. Subtract the mean inside the window from the average of the means of the five-hour intervals immediately before and after it. Require five readings inside and three on each side. Count a gap as missing. Report both signed depths and compare each with all eligible sample-centered windows of the same width in Q2. Those windows overlap and are not independent trials.

The [test script](../tests/clock.mjs) accepts a third record by base name only after constructing the clock. Neither the period search nor the ranker receives planet names, catalog periods or Q2 brightness values.

NASA Ames supplied the original Kepler photometry via MAST. NASA’s Science Mission Directorate funded the mission. The extracts, processing notes and product hashes are recorded for [Q1](../data/kepler-10.json) and [Q6](../data/kepler-10-q6.json).
