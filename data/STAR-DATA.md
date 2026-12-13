# The UMBRA sky

This is an all-sky sample of 4,989 real catalog entries. The positions are fixed at J2000.0. Moving a simulated lens across them is a thought experiment. It does not imply that these stars actually sit behind the same black hole.

## Reading the stars

Each row of `stars.json` is an array in the following order.

| Column | Quantity | Units |
| --- | --- | --- |
| 0 | Hipparcos identifier | HIP integer |
| 1 | Right ascension | degrees, 0 ≤ RA < 360 |
| 2 | Declination | degrees, south negative |
| 3 | Catalog visual magnitude | V, smaller is brighter |
| 4 | Color index | B−V, smaller generally means bluer |
| 5 | Proper name where provided | string, otherwise empty |

The input has 9,096 rows. We keep the 4,989 with V ≤ 6.00, a Hipparcos identifier and a measured B−V value. The 326 names are a subset of approved names, with at most one label per row. A Hipparcos identifier can cover a multiple system. These tables do not correct for proper motion since J2000, resolve every component, or describe current brightness. In particular, variables may be cataloged near maximum light.

## Sources

- The stellar rows come from [Geir Isene’s starmap 0.1.14](https://github.com/isene/starmap/blob/ef9afa3e1d6b395f9a6b6a9b5c5c87b63bcd8096/data/stars.csv). Its [source notes](https://github.com/isene/starmap/blob/ef9afa3e1d6b395f9a6b6a9b5c5c87b63bcd8096/data/README.md) identify the public-domain star data and the [Unlicense](https://unlicense.org/).
- Equatorial coordinates, V and B−V follow D. Hoffleit and W. H. Warren Jr., *The Bright Star Catalogue*, fifth revised edition, preliminary version, 1991, Astronomical Data Center, [VizieR V/50](https://cdsarc.cds.unistra.fr/viz-bin/cat/V/50). The positions are in the FK5 system at equinox and epoch J2000.0.
- Hipparcos cross-identifications trace to the European Space Agency, *The Hipparcos and Tycho Catalogues*, ESA SP-1200, 1997, [VizieR I/239](https://cdsarc.cds.unistra.fr/viz-bin/cat/I/239). The upstream compilation used the [VizieR catalogue access tool, CDS, Strasbourg, France](https://doi.org/10.26093/cds/vizier).
- Stellar names follow the [International Astronomical Union Working Group on Star Names](https://exopla.net/star-names/modern-iau-star-names/). The [IAU naming guidelines](https://exopla.net/wp-content/uploads/2026/01/IAU-WGSN-Guidelines.pdf) allow these names to be used alongside scientific designations. No name histories, constellation artwork or descriptive text from that catalog are reproduced.

## Constellation figures

The optional `lines.json` maps each of the 88 three-letter constellation abbreviations to a list of polylines. Consecutive HIP numbers in one polyline define a segment. These are conventional drawings. The actual constellation areas are defined by sky boundaries.

We adapted [Olaf Frohn’s d3-celestial line data](https://github.com/ofrohn/d3-celestial/blob/7e720a3de062059d4c5400a379146a601d9010e0/data/constellations.lines.json), under the BSD 3-Clause license reproduced below. The underlying [IAU and Sky & Telescope charts](https://www.iau.org/IAU/IAU/Astronomy-FAQs/Constellations.aspx) by Roger Sinnott and Rick Fienberg, with patterns by Alan MacRobert, are under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Frohn modified some patterns. Our conversion replaces sky positions with the nearest catalog identifiers within one arcminute, splits strokes at seven missing vertices, and combines the two parts of Serpens in one list. This yields 730 segments in 152 polylines.

## Reproduction

Run `python3 tools/catalog.py --out data` with Python 3.9 or later to regenerate the extracts. The script verifies both pinned inputs by SHA-256. With local copies of the originals, use `--source stars.csv --figures constellations.lines.json`. Use `--stars-only` to omit the constellation data.

| Output | SHA-256 |
| --- | --- |
| `stars.json` | `70e2fd2a79aef2ea4f5a25f8ce228262e8f3dfbe53c9fd87ffcf7168592831f9` |
| `lines.json` | `4e8d4aaebf7a71f38629beb917ac6ad2926f4312fac7da75ce3a00c1d5315b0b` |

## License for d3-celestial line data

Copyright (c) 2015, Olaf Frohn
All rights reserved.

Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.

3. Neither the name of the copyright holder nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
