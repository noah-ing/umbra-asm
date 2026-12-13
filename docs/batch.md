# Scan a directory of light curves

Run the browser's period search, shuffled control, holdout test and isolation forest from a terminal. Each file gets its own fit and its own forest. The runner works locally and makes no network requests.

Use Node.js 18+ and Python 3.9+ with their standard libraries. The two kernels run through WebAssembly, so the build does not need an x86 processor, assembler or Linux installation.

## Run the included records

From the repository root on macOS or Linux, run

```sh
make wasm
node tools/batch.mjs data/kepler-10.csv data/hat-p-7.csv > runs.jsonl
```

On Windows without Make, these commands build just the two required modules and run the same examples. Use Command Prompt for UTF-8 byte redirection.

```bat
py -3 tools/arena.py src/transit.s build/transit.wasm
py -3 tools/arena.py src/forest.s build/forest.wasm
node tools/batch.mjs data/kepler-10.csv data/hat-p-7.csv > runs.jsonl
```

Supply one or more paths. For example, a Unix shell can expand `node tools/batch.mjs observations/*.fits`. Files run sequentially in argument order. The output has one JSON object per line, including the path as supplied. Review paths before sharing a report. If a file fails, its line contains `file` and `error`, and processing continues. Exit status is 0 on success, 1 if any input failed and 2 for missing inputs or a startup failure.

## Formats

- **CSV** accepts up to 2 MiB of UTF-8 text containing time in days and positive flux, optionally headed by `time_days,flux` or `time,flux`. The importer divides flux by its median. The first timestamp defines day zero.
- **FITS** accepts uncompressed `.fit` or `.fits` files up to 128 MiB with an empty primary image and a fixed-width Kepler or TESS `LIGHTCURVE` table in the first extension. The [reader](../web/fits.js) requires `TIME`, `PDCSAP_FLUX` and a quality column. It keeps finite times and positive finite flux with zero flags. Short cadences can be grouped to roughly five minutes. Bins must retain more than half their samples. Large files can require wider bins.
- Both inputs need 32 to 8,192 usable samples after grouping. Times must increase with gaps of at least 0.00049 days, about 42.3 seconds. The span must exceed one day and be at most 3,650 days.

## Reading a line

| Key | Meaning |
| --- | --- |
| `sha256` | Digest of the original file bytes |
| `raw`, `valid`, `bin` | FITS input rows, retained rows before grouping, and rows per group |
| `samples`, `span_days` | Size and baseline of the series actually searched |
| `search` | Best box fit and competing peaks. Periods, epoch and duration are in days. `explained` is the fraction of variance explained. |
| `shuffled` | Best fit after one seeded permutation of the flux values |
| `test` | Fit on the first 70% of samples, then the number of sampled and dimmer windows in the remaining 30%. A missing fit gives `null`. A missing comparison gives a null depth. |
| `forest.peaks` | Up to five unusual dimmings after masking the primary signal, ordered by isolation score. `t` and `width` are in days. |

Add `time_origin_days` to `search.epoch_days` or a peak's `t` to recover the input clock. For FITS, also add `bjd_reference` to obtain the barycentric Julian date in TDB. CSV files carry no assumed astronomical reference. Multiply a reported depth by one million for parts per million of the input median.

The rounded Kepler-10 CSV and original full-precision FITS illustrate how nearby periods can tie. Both recover 38 supported events with 23.86% explained variance and 11 of 11 dimmer test windows. Their winning periods differ by about 17 seconds, and the strongest residual shifts by one long cadence. Printed digits are useful for reproducing the computation. The fit has no formal error bars. See [period search](transits.md) and [outlier ranking](outliers.md) for limitations.

Run `node tests/batch.mjs` to check the bundled CSVs, a synthetic TESS file and recovery from invalid inputs. Pass the folder containing the five original Kepler FITS products as an optional argument to check those files too.
