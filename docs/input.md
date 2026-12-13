# A light curve of your own

[Open a file](https://noah-ing.github.io/umbra-asm/#open) in a modern browser. Analysis stays on the device. UMBRA does not transfer file contents to a server. You can save the search result as JSON.

For an immediate test, download [the Kepler-10 sample](https://raw.githubusercontent.com/noah-ing/umbra-asm/main/data/kepler-10.csv). Or open an uncompressed [Kepler or TESS SPOC light curve](fits.md) up to 128 MiB. The reader expects calibrated PDCSAP flux and quality flags. Compressed archives, images and target pixels are outside its scope.

## Browser CSV format

Provide an optional header of `time_days,flux` or `time,flux`. Each later line contains two finite numbers separated by a comma. Here are the first few lines of a small example.

```csv
time_days,flux
0.0000,10003.1
0.0204,9997.8
0.0408,9999.2
```

- Supply **32 to 8,192 rows** within a 2 MiB file. Use a period as the decimal separator. Plain decimal and scientific notation are accepted.
- Time in days must increase, with at least 43 seconds between samples. The full span must exceed one day and stay within 3,650 days. Use one time system throughout. Keep gaps.
- Use finite, positive, varying brightness. Flux is divided by the median and time is measured from the first row. Avoid magnitudes, negative residuals and uncorrected trends.
- The browser evaluates periods from 0.5 to at most 20 days. The first 70% of the record must also span more than one day to evaluate the holdout. Read [what the score means](transits.md) and [why an outlier needs follow-up](outliers.md).

The [Linux assembly scanner](survey.md) has its own stricter decimal grammar, a larger row limit and expects pre-normalized flux.
