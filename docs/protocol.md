# Can a stellar light curve tell time forwards from backwards?

This file fixes a test on nine additional TESS targets before running the search on their brightness measurements. The [pulse experiment](pulse.md) on LP 310-34 informed the design. We know the data source, the metadata, the sample size and the direction assignments in advance. We make no claim that these stars are new or that any particular one flares.

## Sample

Take **all nine** FITS files in the [test directory](https://github.com/spencerw/tess_flare/tree/8b759fdd528790ad0d532eb68e4ccf3a39f8e7bb/test_files) of the `tess_flare` repository at the linked revision. The [manifest](../data/tess-sample.json) records their NASA TESS identifiers, SPOC releases and hashes. This is a convenience sample from a flare software project. It contains different kinds of stars. It cannot tell us how well a direction test works on the wider sky.

## Procedure

1. Use the unbinned two-minute [reader](../web/fits.js) with zero quality flags, positive finite corrected flux, finite times and normalization by the median. Preserve gaps.
2. Hash the UTF-8 string `UMBRA`, one line feed and the product's lowercase hexadecimal SHA-256. If the first **byte** of this new SHA-256 is odd, reverse the values and reflect their elapsed times about the middle of the record. Otherwise leave them in place. This happens to reverse positions 1, 3, 5, 7 and 9 in filename order.
3. Give only elapsed days and relative flux to the [scanner](../web/pulse.js). Fit 2-minute rise and 10-minute decay constants and the mirrored pulse, with an independently fitted level and nonnegative amplitude. Retain the five strongest distinct windows by the larger of the two reductions in squared error. No target labels or per-star tuning.
4. The **primary** direction estimate is the sign of the sum of fast-rise gain minus slow-rise gain across the five windows. A positive sum means chronological. The **secondary** estimate is the majority vote by window, with equal weights. Ties, fewer than five windows and unreadable light curves count as misses. Report every target, including failures.
5. For a descriptive control, repeat both scores after shuffling the flux at fixed times. Use the 64 deterministic permutations per target in [the test driver](../tools/arrow.mjs). Compare the number of correct assignments. Shuffling destroys time correlations. This control cannot establish an astrophysical false-alarm probability.

The working hypothesis is that a fast rise followed by a longer tail will tend to put the weighted estimate in the correct direction. One target gets one vote in the final count. Reversing the same light curve does not create a second observation. The entire calculation is retrospective.

## Reproduce

Use the fetch instructions in [the pulse notes](pulse.md) to obtain the nine pinned files, then run

```sh
make wasm
node tools/arrow.mjs build/nine --control > build/arrow.json
```
