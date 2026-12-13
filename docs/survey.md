# A planet search under 4 KiB

On x86-64 Linux, build the scanner with GNU binutils and feed it a light curve.

```sh
make build/survey
./build/survey < data/kepler-10.csv
```

The executable reads standard input, searches for a periodic dip and writes one line of JSON. The only system calls are read, write and exit. The build here produces a 3,720-byte static ELF with about 3 MiB of zero-initialized working storage. The measurements are separate.

```json
{
  "period_days": 0.8374557168,
  "duration_hours": 1.658554877,
  "phase": 0.072509765625,
  "baseline": 1.000003410883,
  "depth_ppm": 155.946,
  "power": 0.238634765,
  "samples": 1432,
  "in_box": 123,
  "events": 38,
  "trials": 16840,
  "boxes": 54737664
}
```

## What the output means

The strongest box fit repeats about every 20 hours. Its 123 in-window samples average about 156 parts per million below the out-of-window level. The model explains roughly 24% of the measured variance. The extra digits let you compare programs. They say nothing about the uncertainty of a physical orbit.

For each integer `k`, the predicted center is `first_time + (k + phase) * period_days`. The interval spans half the reported duration on each side. The `events` count includes only cycles with at least two measurements inside the fitted interval whose mean falls below the baseline. A box straddling the start of the data can also contribute.

The `trials` count includes all frequencies evaluated at every refinement level. The `boxes` count includes all combinations of phase and width, even those discarded for inadequate coverage. Adjacent windows share observations. These counts do not measure independent evidence.

The scanner searches periods between half a day and the smaller of 20 days or half the record span. Its strongest peak may be an alias, stellar variability or an instrumental effect. For the model, control experiments and interpretation, see [the search notes](transits.md).

## Input contract

- Supply a CSV of up to 2 MiB with 32 to 32,768 measurements. The exact first line `time_days,flux` is optional. Use LF or CRLF line endings. The final newline is optional.
- Write unsigned decimal numbers with at most 15 digits per field, excluding the decimal point. Include a digit on each side of any decimal point. No spaces, exponents, comments, empty rows or missing values.
- Time is nonnegative and strictly increasing. The record must span more than one day and at most 3,650 days. Times can be relative or absolute.
- Flux is positive and varies. Divide by a representative brightness before scanning so that the typical flux is near one. The scanner rejects values above 1,000. The reported depth is a difference in supplied flux units multiplied by one million.
- An invalid input or absence of an adequately sampled dimming returns status 2 with a message on standard error. A read or write error returns status 1.

## Inside the executable

[The driver](../src/survey.s) parses each decimal into an integer coefficient and a power of ten. Both fit exactly in binary64. The driver subtracts the time origin and standardizes the flux in binary64 before it stores the data as binary32. [The transit kernel](../src/transit.s) folds and evaluates each trial. The coarse scan, four separated peak refinements and final pass use the same rules as [the browser driver](../web/transit.js).

To build without Make, run these commands from the repository root.

```sh
mkdir -p build
as --64 -o build/survey.o src/survey.s
as --64 -o build/transit.o src/transit.s
ld -s -z noexecstack -o build/survey build/survey.o build/transit.o -T src/elf.ld
```

To compare all 11 fields with the browser pipeline on two real records and four synthetic records, run `make build/survey build/transit.wasm` and `node tests/survey.mjs`. The test also checks malformed input, size limits and a record with no adequately sampled fit.
