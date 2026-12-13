# Open a mission light curve

Use the Mikulski Archive for Space Telescopes ([MAST](https://mast.stsci.edu/portal/Mashup/Clients/Mast/Portal.html)) to download a single Kepler light curve (`_llc.fits` or `_slc.fits`) or TESS SPOC light curve (`_lc.fits`). Unzip it first if needed. Choose the light-curve product rather than a target-pixel file or a full-frame image. UMBRA reads the selected file in memory. The reader makes no network requests.

For a known test case, try [Kepler-10, quarter 1](https://mast.stsci.edu/api/v0.1/Download/file?uri=mast:KEPLER/url/missions/kepler/lightcurves/0119/011904151/kplr011904151-2009166043257_llc.fits). After filtering, 1,432 measurements remain. The [period search](transits.md) should recover a dip roughly every 0.8375 days. A periodic dip alone cannot establish that a planet exists.

The reader keeps the numerical precision of the FITS measurements through normalization. The bundled CSV rounds relative flux to nine decimal places. In this example the original measurements give 0.83765 days and the CSV gives 0.83746 days, with the same reported fit score and the same 38 supported events. Rounding is enough to select a nearby trial on a nearly flat peak. The final digits are sensitive to sampling and binning.

## What enters the search

The [reader](../web/fits.js) uses column names and FITS formats to locate the measurements in big-endian binary rows. Each retained observation must have a finite time, finite positive `PDCSAP_FLUX` and a zero `QUALITY` or `SAP_QUALITY` flag. This conservative rule can discard some usable data. Remaining times must increase strictly.

To limit computation, the reader groups consecutive **original** table rows. Its group size is the largest of three numbers.

- One row.
- The native row count divided by 8,192 and rounded up.
- Five minutes divided by the header cadence, rounded to the nearest integer when `TIMEDEL` is present.

A group needs more than half the nominal number of good rows, including at the end of the file. When cadence is available, a group is rejected if a gap between good timestamps exceeds the corresponding row separation by more than half a cadence. This preserves ordinary gaps and avoids averaging across large time jumps. Binning can dilute brief transits.

The time and flux of each group are arithmetic means. All fluxes are divided by the median of the good **unbinned** measurements. The time axis begins at the center of the first surviving group. There is no interpolation, outlier clipping, detrending or stitching of multiple files.

## Reader contract

`Fits.read(arrayBuffer)` returns the following fields. The caller should check `file.size <= Fits.maxBytes` before reading the file.

| Field | Meaning |
| --- | --- |
| `rows` | Up to 8,192 pairs of elapsed days and relative flux |
| `mission`, `target` | Kepler or TESS and the KIC or TIC label when available |
| `quarter` | Kepler quarter, including 0, or TESS sector. A missing value is `?` |
| `raw`, `valid`, `bin` | Native row count, usable row count and nominal group size |
| `origin`, `firstGood` | First output time and first good native time in the mission clock |
| `bjdRef` | 2,454,833 for Kepler or 2,457,000 for TESS |
| `cadence`, `median` | Native cadence in days, or 0 when absent, and the flux normalization |

For an elapsed time `t`, the corresponding barycentric Julian date in TDB is `bjdRef + origin + t`. The transit search has separate requirements, including varying flux, at least 32 samples and more than one day of observations.

The reader accepts a standard empty primary image followed by a fixed-width `LIGHTCURVE` binary table. It limits input to 128 MiB, one million rows, 65,536 bytes per row, 128 columns and 64 FITS blocks per header. It excludes variable-length arrays, scaled measurement columns, shifted time bases and custom pipeline schemas. It ignores later extensions and does not verify FITS checksums or authenticate user files.

## Reproduce the checks

```sh
node tests/fits.mjs
```

This builds a synthetic TESS-style table in memory, exercises quality cuts, nonfinite values, binning and time gaps, and checks rejection of malformed or unsupported inputs.

For the optional archive comparison, start at the repository root. The first two commands download five pinned Kepler DR25 products and verify their SHA-256 hashes. Both write regenerated data to a temporary build folder.

```sh
python3 tools/kepler.py --fits build/fits --out build/extracts --download
python3 tools/kepler90.py --fits build/fits --out build/extracts --download
node tests/fits.mjs build/fits
```

The last command compares every output point for [HAT-P-7 Q0](../data/hat-p-7.json) and [Kepler-10 Q1](../data/kepler-10.json) with the independent Python extracts. It checks all three quarters of [Kepler-90](../data/kepler-90i.json) for retained counts and verifies every point in the published-ephemeris windows. The five original files come from NASA Ames via MAST. NASA’s Science Mission Directorate funded Kepler.

## Two-minute TESS mode

The [TESS instrument](pulse.md) uses `Fits.read(buffer,{twoMinute:true})`. This preserves each usable measurement and requires a SPOC version header, TESS identity, a QUALITY column and a nominal cadence of 120 ± 0.1 seconds. The shortest retained separation must also be within that tolerance. It accepts at most 32,768 input rows, at least 32 good ones and normalized flux up to 1,000. Very sparse records can fail the adjacent-sample requirement. The default reader used by the planet search still groups short cadences.

## Check one real TESS file

[Mas-Buitrago et al. (2025)](https://www.aanda.org/articles/aa/pdf/2025/03/aa52387-24.pdf) studied the flaring M dwarf LP 310-34 (TIC 461654150). Their [research archive](https://github.com/pedromasb/flaring-MDwarfs) includes a NASA Ames two-minute SPOC light curve from sector 20. Of 18,954 original measurements, 16,552 pass the quality and flux filters. The reader retains 5,545 six-minute groups spanning 26.32 days. This test checks the data conversion. Stellar activity can also produce signals in a search for transits.

```sh
make wasm
curl -fL 'https://raw.githubusercontent.com/pedromasb/flaring-MDwarfs/aa8d44599809b63d2df871da5664368a5e59ea77/data/TESS/tess2019357164649-s0020-0000000461654150-0165-s_lc.fits' -o build/tess20.fits
node tests/tess.mjs build/tess20.fits
```

The [optional test](../tests/tess.mjs) checks the source SHA-256 and a digest of the normalized values against an independent Python extract, rounding elapsed days to eight decimal places and relative flux to nine.

## Format references

- [Kepler Archive Manual](https://archive.stsci.edu/files/live/sites/mast/files/home/missions-and-data/kepler/_documents/archive_manual.pdf), Appendix A.1.
- [TESS Science Data Products Description Document](https://archive.stsci.edu/files/live/sites/mast/files/home/missions-and-data/active-missions/tess/_documents/EXP-TESS-ARC-ICD-TM-0014-Rev-F.pdf), revision F, Tables 13 and 14.
- [NASA TESS Light Curve File tutorial](https://heasarc.gsfc.nasa.gov/docs/tess/LightCurveFile-Object-Tutorial.html).
