# AA Doradus from the ground

[ground.csv](ground.csv) contains 183 published times of primary minimum for AA Doradus, sorted by date. They span 2000–2014, before TESS observed this system. The [timing check](../docs/clocks.md) compares them with the nearest predictions of published clocks.

| Source | Timings | Observations | Original table |
| --- | ---: | --- | --- |
| K11 | 13 | South African Astronomical Observatory, 2000–2010 | [D. Kilkenny 2011, MNRAS 412, 487, Table 1](https://academic.oup.com/mnras/article/412/1/487/985864) |
| SW | 163 | SuperWASP, September 2008 to March 2011 | [M. E. Lohr et al. 2014, A&A 566, A128](https://doi.org/10.1051/0004-6361/201424027), [Table A.1](https://arxiv.org/pdf/1405.6001#page=13) |
| K14 | 7 | South African Astronomical Observatory, 2011–2014 | [D. Kilkenny 2014, MNRAS 445, 4247, Table 1](https://academic.oup.com/mnras/article/445/4/4247/1754007) |

## Reading the file

- `source` identifies the table above.
- `bjd` is the full Barycentric Julian Date in days. Add 2,440,000 to the values printed by Kilkenny and 2,450,000 to those printed by Lohr et al. Subtract 2,457,000 from the full date to compare with the bundled TESS times.
- `error_days` is the uncertainty quoted by the authors, in days. Kilkenny gives errors in the final decimal place. For instance, (3) corresponds to 0.00003 day. SuperWASP gives a separate column.

Each time and error was checked against the HTML and PDF versions of each Kilkenny table or the [arXiv](https://arxiv.org/abs/1405.6001) and [Open University](https://oro.open.ac.uk/40457/1/wasp_pceb.pdf) copies of Lohr et al. The conversion retains the printed decimal places. There are 183 distinct timestamps. All 183 map to distinct primary eclipse cycles under the Kilkenny 2014 equation.

## What the timings represent

Kilkenny measured eclipse centers at Sutherland. The 2014 fit used the observatory's measurements through 2014, so the close agreement of K11 and K14 with that fit is expected.

SuperWASP used a separate survey. Lohr et al. derived a mean light curve and fitted it to individual nights. A fit can estimate a primary minimum even if the telescope missed the deepest part of the eclipse. We use the authors' selected timings in Table A.1 and omit the points they excluded in Table A.2. See [sections 2.1–2.3](https://arxiv.org/pdf/1405.6001#page=3) for the fitting and selection methods.

These are published estimates. We did not refit the ground photometry, recalculate barycentric corrections or establish a common error model. Agreement across copies checks transcription only.
