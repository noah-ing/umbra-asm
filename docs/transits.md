# A blind search for periodic dips

A short stretch of Kepler photometry lets us test a simple question. Can the code recover a known planet's period from times and brightness alone, then predict when the star will dim in observations it has yet to see?

The search accepts only time in days and relative flux. The targets were chosen because they contain known transits. Their published periods enter the tests **after** the fit. These are recoveries of known systems. A dip can have other causes, including an eclipsing binary, stellar activity or detector systematics.

## What the observations show

| Kepler data | Samples | Period from search | Archive comparison | Fitted drop | Variance explained | Shuffled control |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [HAT-P-7, Q0](../data/hat-p-7.csv) | 2,840 | 2.20494 d | [2.2047354 d](https://exoplanetarchive.ipac.caltech.edu/overview/HAT-P-7) | 6,164 ppm | 96.94% | 2.21% |
| [Kepler-10, Q1](../data/kepler-10.csv) | 1,432 | 0.83746 d | [0.8374907 d](https://exoplanetarchive.ipac.caltech.edu/overview/Kepler-10) | 156 ppm | 23.86% | 3.88% |

The archive lists multiple solutions. The comparison uses one rounded literature period for each known planet b. Extra digits here help reproduce the calculation. They do not imply measurement precision. A box is a rough description of a real transit, especially at Kepler's long cadence.

### Predict the last 30%

Use the first 70% of the time-ordered samples, rounded down. Run the entire period search on this subset. Freeze the period, epoch and duration. In the remaining measurements, compute the average flux in the predicted windows and compare it with the average outside them.

| Light curve | Training samples | Training period | Observed test windows below outside mean | Samples in test windows | Held-out drop |
| --- | ---: | ---: | ---: | ---: | ---: |
| HAT-P-7 | 1,988 | 2.20589 d | 2 of 2 | 85 | 6,117 ppm |
| Kepler-10 | 1,002 | 0.83724 d | 11 of 11 | 29 | 124 ppm |

Only predicted windows containing observations enter this comparison. Some windows contain very few samples. Each window counts once for the dimmer-window tally. The drop uses the means over individual samples, so more densely sampled windows weigh more. The held-out test applies to the period fit. The mission pipeline and file-level relative flux normalization precede the split.

### Break the timing

Keep every observation time and reassign fluxes with a seeded Fisher–Yates shuffle. Then repeat the entire search. Even the shuffled data have a winning period. The large drop in explained variance is a useful control for time ordering. One shuffle cannot establish a false-alarm probability. Shuffling also destroys correlated noise.

## How the search works

The [assembly kernel](../src/transit.s) implements a binned version of [box least squares](https://arxiv.org/abs/astro-ph/0206099). It folds the time series at one trial frequency, accumulating the number and sum of observations in each phase bin. Prefix sums turn a search over many box widths into two subtractions per candidate. Copying the first bins to the end allows a transit to straddle phase zero.

Let $N$ be the number of observations. Standardize flux to zero mean and unit population variance. A window containing $m$ points with standardized sum $S$ has mean $S/m$, while the rest have mean $-S/(N-m)$. The two-level model explains this fraction of the total sum of squares

$$
R^2 = \frac{S^2}{m(N-m)}.
$$

Require a negative sum, at least six observations inside and more observations outside than inside. Cross-multiplication against the current winner avoids a division for most boxes. The output includes the score, bin bounds, in-window count and sum. The [JavaScript driver](../web/transit.js) converts these to days and relative flux.

- The search spans 0.5 days to the shorter of 20 days or half the time baseline. Frequencies are evenly spaced. Adjacent trials differ by at most 1/256 of an orbit over the baseline until the 24,577-point cap applies.
- At each trial, 128 phase bins and widths of 1–18 bins cover duty cycles of about 0.78% to 14.06%.
- Refine up to four peaks separated by approximately 0.2 cycles of drift across the baseline. Each gets up to 49 evaluations at 512 bins. The strongest gets up to 17 evaluations at 2,048 bins. The displayed periodogram uses the initial samples, so the refined fit can score slightly higher.
- Counting all phases and widths visited, including rejected windows, the two full searches examine 26,723,328 and 54,737,664 boxes. The trials are highly correlated. The best period can be a harmonic or sampling alias.
- The fitted epoch is a mid-window time in the first cycle. Full-search supported events have at least two in-window points whose average is below the fitted outside level. This descriptive count differs from the held-out tally above.

## Check it independently

Run `make check` from the repository root on x86-64 Linux. The [test suite](../tests/transit.mjs) compares all five native and WebAssembly outputs for 28,583 trial fits, including the complete coarse grids on both real series and a synthetic injection. A separate double-precision calculation scans individual points without prefix sums at selected frequencies. The tests also change the last 30% of the flux values and check that the period learned on the first 70% stays fixed.

The kernel assumes a power-of-two phase bin count up to 2,048 and one arena per executing instance. Its caller stores standardized single-precision pairs at byte 32,832. The [Wasm builder](../tools/arena.py) maps the same indexed memory operations to a linear buffer. The browser wrapper accepts 32–32,768 samples in strictly increasing time order over more than one and at most 3,650 days. The search settings are designed for these short Kepler segments. Longer, sparse or strongly variable records need their own treatment.
