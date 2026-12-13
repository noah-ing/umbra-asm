# Where does the clock start?

**An unresolved timing discrepancy in AA Doradus.** In TESS sector 11, the darkest samples of 82 primary eclipses fall about **114 minutes later** than the primary-eclipse formula printed in Baran et al. (2021) predicts. An earlier formula from Kilkenny (2014) puts the median within a minute. This check uses both formulas as printed, including their different reference times.

The [five orange peaks](https://noah-ing.github.io/umbra-asm/#binary) are near the end of the **secondary** eclipse. This separate check concerns the much deeper **primary** eclipse. The [original fold](binary.md) took the period from Baran et al. and found its own time origin in the observations. None of its results depend on the published starting time.

[Follow-up](clocks.md) · Time the two edges of each eclipse and check a possible pair of starting dates against 183 ground timings.

## Two predictions for the same dip

Each clock gives a primary minimum at $T_0 + nP$ for integer $n$. Subtract 2,457,000 from BJD to use the TESS time column. Compare the closest predicted minimum to the assembly fit at BTJD 1599.993603.

| Source | Reference BJD | Period in days | Cycle | Predicted BTJD | Fit minus prediction |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Kilkenny 2014, §3](https://doi.org/10.1093/mnras/stu2077) | 2443196.34924 | 0.2615397365 | 58,896 | 1599.993561 | +0.06 min |
| [Baran et al. 2021, §4](https://doi.org/10.1093/mnras/stab620) | 2455681.9153693 | 0.2615397323 | 11,157 | 1599.914163 | +114.39 min |

The printed primary equation also appears on [page 4 of the preprint](https://arxiv.org/pdf/2105.01074#page=4). The two periods differ by about 0.36 milliseconds per orbit. That difference changes the relative timing by less than a tenth of a second across this sector. A clock can repeat at the right interval and still start at the wrong phase.

## An independent check without the assembly fit

The [test](../tests/timing.py) takes the faintest reading in each group below 80% of the sector median. A gap of more than 72 minutes starts a new group. Both thresholds were chosen after seeing the data. No period enters selection. The groups measure primary eclipses at two-minute cadence. A single faintest reading is a rough time marker, particularly for a flat minimum.

For each marker subtract the nearest predicted time. Positive values mean the observation came later. The table shows the median signed difference over all 82 events.

| Input from TIC 425064757 | Kilkenny | Baran et al. |
| --- | ---: | ---: |
| Corrected flux, bundled CSV | −0.43 min | +113.90 min |
| Corrected flux, full FITS precision | −0.43 min | +113.90 min |
| Simple aperture flux, full FITS precision | −0.36 min | +113.98 min |

With corrected flux, all 82 differences for the second formula lie between +111.08 and +117.22 minutes. Moving the threshold to 75%, 85% or 90% keeps every selected time. Both flux channels come from the same telescope exposures. They share timestamps and are not independent observations.

## A check from the ground

[Table 1 of Kilkenny (2014)](https://academic.oup.com/mnras/article/445/4/4247/1754007) gives seven times measured at the South African Astronomical Observatory from 2011 to 2014. These observations predate TESS. The table uses BJD minus 2,440,000. Subtract 17,000 from each entry to put it on the same scale as the TESS column.

All seven ground timings are **114.25 to 114.34 minutes later** than the nearest primary minimum from the 2021 equation. The median difference is +114.31 minutes. This check uses neither the TESS time column nor a brightness threshold. The seven measurements helped establish the 2014 clock, so their close agreement with it is expected.

This is a follow-up on a known binary. The cause of the discrepancy is open. Check the intended reference epoch, cycle convention and a second observing sector before suggesting any correction. The offset alone provides no evidence of a change in the orbit or a new object.

## Repeat the check

Run from the root with Python 3.9+. The first command uses the included [15,295 readings](../data/aa-dor.csv). The optional second pass uses a separate fixed-layout reader after checking the SHA-256 of the [pinned NASA Ames SPOC product](../data/tess-sample.json). It verifies the TDB clock, time reference, mid-exposure convention and columns, then reads the quality-zero samples directly.

```sh
python3 tests/timing.py
python3 tools/tess_sample.py --download --fits build/nine
python3 tests/timing.py build/nine
```
