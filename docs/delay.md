# Timing the shallow eclipse of AA Doradus

[Inspect the delay](https://noah-ing.github.io/umbra-asm/#delay) · [Two eclipse clocks](clocks.md) · [TESS sector 11 data](../data/aa-dor.csv)

**Does the shallow eclipse fall exactly halfway between two deep eclipses?** In 78 complete triples it falls **4.95 seconds late on average**. The telescope sampled the brightness every 120 seconds. A single orbit gives a noisy answer. Across the 78 orbits, 49 shallow eclipses arrive late and 29 arrive early.

## One orbit, three measured times

Call two consecutive deep eclipse centers $A_n$ and $A_{n+1}$ and the intervening shallow center $B_n$. All three times are in days. For each complete triple, calculate the delay in seconds.

$$
d_n = 86400\left[B_n - \frac{A_n + A_{n+1}}{2}\right]
$$

In the first complete triple, half the measured time between deep eclipses is 11,304.23 seconds. The shallow eclipse occurs 11,304.89 seconds after the first deep one, giving a delay of **+0.66 second**.

A constant added to every timestamp cancels. The [114-minute discrepancy](clocks.md) in predictions from the published reference dates therefore has no effect on this measurement. Subtracting the medians of two separate sets of prediction errors would lose the pairing.

The [assembly routine](../src/contact.s) interpolates the two crossings of a fixed brightness level and averages their times. A fit to the deep eclipses tells the [search](../web/contact.js) where to look for each shallow one, within 13 minutes of half an orbit. The midpoint in the equation uses the **observed** deep eclipses. Neither published timing equation enters the measurement.

At crossing levels of 0.80 and 1.010 times the sector median, we recover 80 deep and 82 shallow centers. Four shallow centers lack a complete pair of neighbors. The [pairing code](../web/lag.js) requires consecutive cycle numbers, so no triple spans the long observing gap.

| Observations | Triples | Mean delay | Median delay |
| --- | ---: | ---: | ---: |
| Before the gap | 35 | +3.15 s | +2.85 s |
| After the gap | 43 | +6.40 s | +6.51 s |
| Combined | 78 | +4.95 s | +5.64 s |

## How much does the mean depend on the sample?

The sample standard deviation is **12.60 seconds**. Dividing by $\sqrt{78}$ gives 1.43 seconds under an independence assumption. Adjacent triples share a deep eclipse. An error in that center moves both delays in the same direction.

The [x86-64 bootstrap](../src/blocks.s) resamples consecutive runs of delays to preserve some of this dependence. For each of 8,000 replicates it draws blocks with replacement separately on either side of the gap. A block wraps around within its own interval. The final block is trimmed to keep exactly 35 and 43 delays respectively. Each replicate is the mean of all 78 draws. The random generator is xorshift32, seeded with the target's TIC number, 425064757.

We use four orbits per block as an illustration and repeat with one and eight. The displayed endpoints are the 2.5th and 97.5th percentiles of the resampled means. They describe sampling variation **conditional on the measured centers**. The method treats each interval as statistically stable, joins its ends artificially and can miss longer correlations. It cannot account for a systematic offset shared by all measurements.

| Orbits per block | Lower 2.5% point | Upper 97.5% point |
| ---: | ---: | ---: |
| 1 | +2.14 s | +7.69 s |
| 4 | +2.82 s | +7.11 s |
| 8 | +3.09 s | +6.89 s |

We use linear interpolation between order statistics at fractional rank $p(N-1)$, counting from zero. A narrower interval with longer blocks need not mean more information. As the blocks grow, fewer distinct groups contribute, and a circular block that covers an entire segment has exactly the original segment mean.

To check the choice of brightness level, repeat the full measurement at five deep levels from 0.70 to 0.90 in steps of 0.05 and six shallow levels from 0.995 to 1.020 in steps of 0.005. Refit the deep timings for each deep level. Across these 30 combinations, 77–79 triples qualify and mean delays range from **+4.51 to +6.01 seconds**. Both the measured centers and the sample membership can change.

## A different way to time the eclipses

The [profile fit](../tools/foldlag.py) uses the same sector but does not time shallow eclipses by crossing a fixed brightness. It builds a common profile of each eclipse type using times relative to the fitted primary clock. At a trial center it fits eight cosine terms on a window of ±18 minutes, allowing each eclipse its own constant brightness offset. It chooses the center of symmetry by least squares. The delay is the difference between the two fitted center offsets. Require at least six samples in each window. This method needs only one primary per secondary, so 80 pairs qualify.

| Test | Fitted delay |
| --- | ---: |
| All 80 pairs, 1,427 deep and 1,433 shallow readings | +5.22 s |
| 37 before the gap, 43 after | +4.75 s and +5.60 s |
| Leave one pair out, all 80 choices | +4.98 to +5.51 s |
| 25 combinations of window and harmonic count | +4.94 to +5.29 s |
| Include a common linear trend for each eclipse type | +6.42 s |

The last row illustrates sensitivity to the assumed shape. Holding the primary clock fixed, a separate 4,000-draw resampling of eight-cycle blocks gives a middle 95% range of +3.53 to +6.91 seconds. Both approaches reuse the same exposures. Neither interval includes the full uncertainty in the physical interpretation.

To run this optional check, use Python with NumPy installed and run `python3 tools/foldlag.py`. For the main method, `make check` compares the [native and browser code](../tests/blocks.mjs) to a separate reference across 24,138 resampled means, including all three block lengths. Each mean and its reserved padding agree byte for byte.

## What light travel time predicts

In a circular binary with unequal masses, the two stars travel different distances around their common center of mass. Light takes time to reach us, shifting the apparent spacing of the eclipses. For AA Dor, the expected [Rømer delay](https://arxiv.org/pdf/1006.3772#page=3) is positive. In the circular model, with orbital period $P$ in seconds and radial velocity amplitudes $K_1$ and $K_2$ in the same units as the speed of light $c$,

$$
\Delta t_{\rm R} = \frac{P(K_2-K_1)}{\pi c}.
$$

[Baran et al. (2021), §5](https://doi.org/10.1093/mnras/stab620) adopt 39.63 and 231.3 km/s and predict **+4.599 ± 0.028 seconds**. They measure **+4.59 ± 0.36 seconds** from 24 pairs of folded eclipses. Their quoted observational uncertainty is the statistical error of the mean. Our single-sector comparison uses overlapping TESS observations and a different estimator. Its agreement in sign and scale is a consistency check.

A small eccentricity can increase or decrease the delay. Eclipse shape, illumination and finite exposure time can also shift a measured center. In another binary, HW Virginis, [Baran et al. (2018), Figures 11–12](https://doi.org/10.1093/mnras/sty2473) discuss how the geometry at eclipse contacts affects timing. [Esmer et al. (2024), p. 231](https://www.ta3.sk/caosp/Eedition/FullTexts/vol54no2/pp228-233.pdf#page=4) found an apparent timing periodicity there at 120-second cadence that disappeared at 20 seconds. Neither result supplies a correction for AA Dor. Interpolation alone cannot establish accuracy at the few-second level.

## Can the delay identify a reference date?

**No.** [Figure 5](https://arxiv.org/pdf/2105.01074#page=5) shows residuals around two fitted clocks. [Figure 6](https://arxiv.org/pdf/2105.01074#page=5) shows the measured shifts between the folded eclipses. Neither gives the absolute time of an individual primary minimum.

Using the [printed coefficients](clocks.md) alone, the nominal delay at cycle $n$ in seconds is

$$
86400\left[T_{\rm sec}-T_{\rm pri}-P_{\rm pri}/2+n(P_{\rm sec}-P_{\rm pri})\right]
= 5.42884464 - 0.00071712n.
$$

A common shift in both reference dates cancels at fixed $n$. Choosing the nearest primary to the sector 11 fit origin at BTJD 1599.993593 changes $n$. The following values evaluate the equation at that one epoch.

| Shift in both dates | Nearest cycle | Nominal delay |
| --- | ---: | ---: |
| As printed | 11,157 | −2.5721 s |
| +2,633 days | 1,090 | +4.6472 s |
| +2,650 days | 1,025 | +4.6938 s |
| +2,667 days | 960 | +4.7404 s |

The three trial dates differ by 65 cycles per step, just **0.0466 second** in nominal delay. This is well below even the published statistical error on the mean. With a single common period the cycle dependence would vanish entirely.

The fitted periods differ by 0.72 millisecond, smaller than the quoted secondary period uncertainty of 0.95 millisecond. Over 11,157 cycles that uncertainty term alone scales to 10.6 seconds, before considering covariances with the fitted reference time. The negative extrapolation in the first row does not establish an early eclipse or physical drift. The direct comparison of the three measured times avoids that extrapolation.

## Reproduce the mean

Run this from the repository root with Python 3.9 or later. It uses the [double-precision reference](../tests/contact.py) to recover all centers from the CSV.

```sh
python3 - <<'PY'
import json
import statistics
import subprocess
import sys

events = json.loads(subprocess.check_output(
    [sys.executable, "tests/contact.py", "--json"]))
a = dict(events["primary"])
lag = [86400 * (b - (a[n] + a[n + 1]) / 2)
       for n, b in events["secondary"] if n in a and n + 1 in a]
print(len(lag), statistics.mean(lag), statistics.median(lag))
PY
```
