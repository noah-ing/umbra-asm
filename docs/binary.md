# When the answer is right for a different reason

[Remove the five selected orbits](https://noah-ing.github.io/umbra-asm/#binary) · [The original test](nine.md) · [Check the calculation](../tests/binary.mjs)

One of the most convincing answers in the nine-star challenge came from **TIC 425064757**. All five windows favored a rapid rise. The program correctly called the direction of time. A closer look explains why a correct answer alone cannot identify a flare.

After scoring the records, we checked the target against [the TESS study of AA Doradus](https://academic.oup.com/mnras/article/503/2/2157/6158401). Its table identifies this target as AA Doradus, an eclipsing binary. We used the paper's primary-eclipse period of **0.2615397323 days**, about 6 hours 17 minutes. This is a follow-up using published timing. The nine-star classifier never received this information.

## Fold the observations

Use the same sector 11 light curve as the direction test. The [extract](../data/aa-dor.csv) holds 15,295 normalized readings. At the fixed period, the assembly [box fitter](../src/transit.s) locates the deep primary minimum. Take its center at BTJD 1599.993603 as the phase origin. Use half an orbit later as a convenient zero for the shallower secondary eclipse. That zero is approximate. The two-minute sampling and coarse template do not resolve small timing delays.

| Window by rank | Orbit index | Minutes from half phase |
| ---: | ---: | ---: |
| 1 | 86 | +13.77 |
| 2 | 78 | +14.69 |
| 3 | 8 | +13.71 |
| 4 | 24 | +15.88 |
| 5 | 74 | +15.15 |

The selected centers span only **2.17 minutes in orbital phase**, just over one exposure interval. Their sharp rises coincide with the end of the secondary eclipse, when light from the companion comes back into view.

## Take those five orbits out

Delete all five cycles from primary center to primary center, removing 943 measurements. Fitting the primary eclipse again at the same period returns the same phase bin. In the remaining 77 orbits sampled around secondary eclipse, take medians in two-minute bins. The median brightness goes from **2.53% below** the sector median near half phase to **5.39% above** it 14 minutes later. The rise happens again without a single point from the selected orbits.

This explains the aggregate shape without requiring five separate flares. It cannot exclude additional variability superimposed on an eclipse. Both the original score and the four incorrect classifications remain in [the results](nine.md).

### A second question

Do the printed equations predict the primary eclipse at the observed time? A [separate check of 82 primary minima](timing.md) finds a timing discrepancy of about 114 minutes for one published reference epoch. The fold above uses the measured epoch.

## Reproduce

Use [the nine-file manifest](../data/tess-sample.json) to verify the NASA Ames SPOC release. The flux column in the plotted extract is normalized to its unbinned median and rounded to eight decimal places. The [check](../tests/binary.mjs) matches the five center times and brightnesses to the original full-precision windows.

```sh
make wasm
python3 tools/tess_sample.py --download --fits build/nine
node tools/aa-dor.mjs build/nine > build/aa-dor.csv
cmp data/aa-dor.csv build/aa-dor.csv
node tests/binary.mjs
```
