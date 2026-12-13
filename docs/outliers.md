# What else is in the starlight?

The deepest dip in [Kepler-10’s 33-day record](../data/kepler-10.csv) occurs only once. Shallower dips recur every 20 hours. How can we find the event that a search for repetition misses?

## Rank what remains

UMBRA masks readings within 0.8 fitted transit durations of each center predicted by the [period search](transits.md). It trains an [isolation forest](https://doi.org/10.1109/ICDM.2008.17) on what remains. Unusual patterns tend to take fewer random splits to separate from the rest.

These are the top results with seed 2026. Time starts at each file’s first sample. Depth is the drop in mean flux relative to the average of the two flanking means, in parts per million (ppm).

| Star | Samples after masking | Windows scored | Center (days) | Width | Depth | Score |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Kepler-10 | 1,237 | 2,857 | 7.17240 | 5 h | 405 ppm | 0.7972 |
| HAT-P-7 | 2,513 | 6,804 | 8.57868 | 2.5 h | 152 ppm | 0.7350 |

**Kepler-10 c** appears in the [NASA Exoplanet Archive’s Q1–Q17 DR25 KOI table](https://exoplanetarchive.ipac.caltech.edu/overview/Kepler-10) with a transit at barycentric Julian date 2454971.679. Add 7.17239702 days to the [first sample](../data/kepler-10.json) at 2454964.51231488. The top window lands just 8.2 minutes later than the catalog time, within one 29.4-minute sample interval. Its center is a sampled time. A single event cannot establish the planet’s 45.29-day period.

**HAT-P-7 b** passes behind its star roughly halfway between primary transits. With phase zero at the fitted primary transit, four of the five selected dips fall between phases 0.499 and 0.516. The fifth is at 0.724. [Borucki et al. (2009)](https://doi.org/10.1126/science.1178312) measured a secondary eclipse of 130 ± 11 ppm in the commissioning data. UMBRA’s window depths are rough local estimates. Phase alone is ambiguous. Even the Kepler-10 c window falls at phase 0.492 of planet b.

### What the model sees

The [trainer](../web/forest.js) subtracts the median flux and divides by 1.4826 times the median absolute deviation. It tests windows of 2.5, 5 and 10 hours. Each needs at least five measurements and 68% of the count expected at the median cadence. Each equal-width flank needs three. Gaps stay empty.

Three features compare the window mean to the local reference, the fainter flank and the overall median. Two more compare the upper quartile and the brighter half of the window to the local reference. Trees receive no target name, calendar date or catalog period.

Each tree draws 128 windows without replacement and makes up to seven random splits along each path. [Assembly](../src/forest.s) follows the branches and sums path lengths. A leaf containing $n$ windows adds $c(n)=2\sum_{j=2}^{n}1/j$ to its depth. With mean corrected length $L$ across 128 trees, the score is $2^{-L/c(128)}$. Shorter paths give higher scores.

UMBRA keeps a dip if its mean is below both flanks and each half is below the local reference. It takes up to five in score order, separating centers by more than the wider window’s full width. Training and scoring share the same data, and nearby windows overlap. Scores rank candidates for inspection. They cannot give the probability that a planet caused a dip.

## Line up the faint signal of Kepler-90 i

[Shallue and Vanderburg (2018)](https://arxiv.org/pdf/1712.05044#page=19) used a convolutional neural network to help identify Kepler-90 i. This replay aligns measurements using **published timing from Table 5**. It does not rerun the network or independently detect the planet.

Transit $k$ is predicted at barycentric Julian date $2455644.3488 + 14.44912k$. The [extractor](../tools/kepler90.py) uses unflagged readings from quarters 3–5 within 12 hours of each prediction. Each window needs at least two readings within 1.4 hours of center and six between 2 and 12 hours away. The outer readings’ median sets the local baseline.

[Fourteen windows](../data/kepler-90i.json) contain 646 readings. The 77 inside the predicted transit average **94.21 ppm below baseline**. Weighting windows equally gives a 97.81 ppm dip. Eleven windows dim and three brighten. The 537 outer readings have a sample standard deviation of 187.60 ppm per reading. The remaining 32 readings lie between the two regions and contribute to neither estimate. Correlated noise, other planets and the choice of baseline can affect the result.

## Reproduce the numbers

Run these commands from the repository root on x86-64 Linux with Node.js 18+ and Python 3.9+. The [forest test](../tests/forest.mjs) compares native, WebAssembly and JavaScript path sums for all 9,661 windows. For each seed from 1 to 32, both stars’ top centers stayed inside their default winning windows. This tests sensitivity to the random splits on fixed data.

```sh
make build/transit.wasm build/forest.wasm build/forest-native
node tests/forest.mjs --sweep
```

The replay script verifies the SHA-256 of each [public Kepler mission file](https://registry.opendata.aws/mast-kepler/) before extracting measurements. A silent comparison means the files match byte for byte.

```sh
python3 tools/kepler90.py --download --fits build/raw --out build/extracts
cmp data/kepler-90i.json build/extracts/kepler-90i.json
```
