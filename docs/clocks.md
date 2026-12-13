# Two eclipse clocks for AA Doradus

[Compare the predictions](https://noah-ing.github.io/umbra-asm/#timing) · [First timing check](timing.md) · [Assembly source](../src/contact.s)

**Both eclipses arrive about 114 minutes later than the equations printed in 2021 predict.** In TESS sector 11, the median delays are 114.370 minutes for the deep eclipse and 114.513 minutes for the shallow one. Add 2,650 whole days to each reference date, keep both periods fixed and count cycles again. The median differences shrink to −0.78 seconds and +0.59 seconds respectively.

We chose this trial after inspecting the discrepancy. It demonstrates how strongly the reference date affects these predictions. The observations alone cannot establish which dates the authors intended. No change to the binary's orbit is needed to account for the offset.

## What changed in the calculation?

[Baran et al. (2021), §4](https://doi.org/10.1093/mnras/stab620) give separate equations for the primary and secondary minima. The [preprint, page 4](https://arxiv.org/pdf/2105.01074#page=4) prints the same dates. In each case the predicted time is a reference date plus an integer number of periods. Dates below are barycentric Julian dates (BJD). The TESS time column uses BJD minus 2,457,000 (BTJD).

| Eclipse | Printed reference BJD | Trial reference BJD | Period in days, unchanged |
| --- | ---: | ---: | ---: |
| Primary | 2455681.9153693 | 2458331.9153693 | 0.2615397323 |
| Secondary | 2455682.046202 | 2458332.046202 | 0.261539724 |

For each observed time, subtract the **nearest** prediction of the same kind. Positive means the observation came later. For a time $t$, period $P$, printed reference $T_0$ and trial shift $D$, all in days on the same scale, calculate

$$
n = \operatorname{round}\!\left(\frac{t-T_0-D}{P}\right), \qquad
r = 86400\,[t-(T_0+D+nP)].
$$

The result $r$ is in seconds. Increasing the primary reference by 2,650 days decreases the nearest cycle number by 10,132 here. The net change in the prediction is only $2650-10132P = 0.0794323364$ day, or **114.383 minutes**. The slightly different secondary period gives **114.504 minutes**. The telescope timestamps stay fixed.

## Measure the centers before reading either equation

The [sector 11 record](../data/aa-dor.csv) contains 15,295 two-minute brightness measurements of TIC 425064757, divided by their median. The [earlier check](timing.md) used the darkest sample in each of 82 deep dips. Several samples can share a nearly flat bottom. Here we time the two steep edges instead.

1. Group readings below 0.80 of the sector median, starting a new group after a gap of more than 72 minutes between low readings. Use the median spacing of rough centers to number the cycles, including gaps.
2. The [x86-64 routine](../src/contact.s) interpolates the time at which brightness crosses the same level on the way down and back up. Take the midpoint. Require three readings below the level and both outside neighbors. Reject a crossing that spans more than 126 seconds. Two primary dips fail these checks, leaving **80**.
3. Fit a straight line to primary centers against cycle number. Search within 13 minutes either side of the fitted half orbit for the shallower secondary eclipse. The surrounding light is brighter than the sector median here, so the crossing level is 1.010. This gives **82** secondary centers. Their search windows depend on the primary fit.

The [browser](../web/contact.js) keeps full dates in double precision and passes only seconds relative to a nearby time into the single-precision assembly routine. The fitted primary period is 0.2615397131 day with a root-mean-square residual of 3.19 seconds. The digits let you reproduce the calculation. The fit uses one sector.

For a separate retrospective check, split at the largest sampling gap. Fit only the 36 earlier primary centers and extrapolate to the 44 later ones. Observed minus predicted times range from −5.03 to +11.04 seconds, with a median of +3.64 seconds. Neither published clock enters that fit.

## Check another sector in the paper itself

In [Figure 4, upper right](https://arxiv.org/pdf/2105.01074#page=5), the deep minimum lies **between the ticks at 1386.30 and 1386.35**. This is an unfolded observation in [TESS sector 3, spacecraft orbit 13](https://heasarc.gsfc.nasa.gov/docs/tess/sector3_summary.html). The table gives calculated times on the figure's BTJD scale. The only measurement taken from the plot is the tick interval.

| Prediction | Primary cycle | Predicted primary | Inside the interval? |
| --- | ---: | ---: | --- |
| Baran et al. as printed | 10,340 | 1386.236201 | No |
| Baran et al. +2,650 days | 208 | 1386.315634 | Yes |
| [Kilkenny (2014), §3](https://doi.org/10.1093/mnras/stu2077) | 58,079 | 1386.315596 | Yes |

This is a coarse check of the published figure. We did not extract a new sector 3 time series or measure a center to seconds from the plot.

## Compare with other records

The [Villanova TESS eclipsing binary catalog](https://tessebs.villanova.edu/0425064757) gives a primary reference time of 1598.4243477344564 BTJD for signal 1, with a quoted uncertainty of about 0.43 second. See [Prša et al., catalog fields](https://arxiv.org/pdf/2110.13382#page=20) for the time convention. This reference is 114.370 minutes later than printed cycle 11,151 and 0.76 second earlier than trial cycle 1,019. It is a separate reduction of overlapping TESS observations.

The [ground record](../data/ground.csv) predates TESS. We compared each published primary time with the nearest prediction, without weighting the observations. Each row reports the median signed difference. The last two columns use **seconds**.

| Observations | Count | Printed 2021, min | Trial 2021, s | Kilkenny 2014, s |
| --- | ---: | ---: | ---: | ---: |
| [Sutherland, 2000–2010](https://academic.oup.com/mnras/article/412/1/487/985864) | 13 | +114.20 | −11.09 | −0.40 |
| [SuperWASP, 2008–2011](https://arxiv.org/pdf/1405.6001#page=13) | 163 | +114.16 | −13.33 | −5.97 |
| [Sutherland, 2011–2014](https://academic.oup.com/mnras/article/445/4/4247/1754007) | 7 | +114.31 | −4.54 | +1.51 |
| All ground timings | 183 | +114.18 | −12.23 | −3.71 |
| TESS sector 11, primary | 80 | +114.37 | −0.78 | +2.15 |

The ground measurements still show several seconds of disagreement with the trial. The Sutherland timings contributed to the 2014 fit. SuperWASP used a separate survey and light-curve template. See [table provenance and limitations](../data/GROUND.md) for selection rules and time scales. We did not refit the ground photometry.

## How many starting dates fit?

In the [interactive test](https://noah-ing.github.io/umbra-asm/#timing), select **Search 400 dates**. The [search](../web/contact.js) tries every whole-day shift from +2,619 through +3,018. This puts the primary reference in the 400 days starting at BJD 2458300, near the first year of TESS observations. For each shift, take the median signed difference separately for each eclipse type. Rank the shifts by the larger of the two absolute medians. Ground timings play no part in this ranking.

**18 of 400** bring both medians within 120 seconds of zero. The best three are shown below in date order. We chose the interval and comparison after inspecting the data. This is an exploration of possible dates, with no statistical significance attached to the best rank.

Adding any whole number of orbital periods to a reference date leaves the predicted times unchanged. Even restricting shifts to whole **days** allows close alternatives. Sixty-five primary periods exceed 17 days by only 7.14 seconds. The corresponding difference for the secondary clock is 7.09 seconds.

| Trial shift | Primary median, s | Secondary median, s |
| --- | ---: | ---: |
| +2,633 days | −7.91 | −6.50 |
| +2,650 days | −0.78 | +0.59 |
| +2,667 days | +6.36 | +7.68 |

The small signed medians can hide scatter. With +2,650 days the median **absolute** discrepancies are 2.12 seconds and 8.22 seconds respectively. Repeating the measurement at five primary levels from 0.70 to 0.90 gives printed-clock medians of +114.370 to +114.387 minutes. At six secondary levels from 0.995 to 1.020, holding the primary fit fixed, they range from +114.492 to +114.535 minutes. Some thresholds change which dips qualify.

These are sensitivity checks. We have no formal confidence intervals for the trial. Finite exposures, asymmetry in the eclipse, correlated errors and uncertainty in each published period all affect second-scale comparisons. Interpolation can put a midpoint between samples without establishing its absolute accuracy. Confirmation of the intended reference dates would require the original timing solution or clarification from its authors.

## Within one orbit

[Time the shallow eclipse relative to its two neighbors](delay.md). This cancels the starting date and tests a much smaller delay.

## Reproduce

From the repository root, Python 3.9+ can run both analyses with the included data. The first uses the darkest samples. The second implements the crossing calculation independently in double precision.

```sh
python3 tests/timing.py
python3 tests/contact.py
python3 tests/contact.py --json
```

The browser's **Save 345 timings** button exports the ground estimates and both sets of TESS measurements. The two columns ending in `_oc_s` are observed minus predicted in seconds, first with the printed dates and then with the selected shift. The source error in days is blank for TESS because the midpoint estimator has no per-event uncertainty model.

The JSON contains pairs of local cycle number and BTJD for each accepted eclipse. On x86-64 Linux, `make check` also runs the [native and browser comparison](../tests/contact.mjs), including all 183 ground times. With this data the assembly and WebAssembly outputs matched byte for byte across 1,804 measurement windows, including repeated threshold trials, and 18 synthetic cases. All 162 default centers agreed with the Python calculation to within 0.3 millisecond. That checks arithmetic consistency. The observations themselves have two-minute sampling.
