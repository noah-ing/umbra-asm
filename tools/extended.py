"""Extract later Kepler-10 observations with the same rules as Q1.

Run python3 tools/extended.py --fits build/raw --download --out data
with kepler.py beside this file. Only Python 3.9+ is needed.
"""
import argparse
from pathlib import Path

from kepler import SOURCES, prepare


LATER = {
    "kepler-10-q6": (
        "kplr011904151-2010265121752_llc.fits",
        "24221fb7c7c43353de09eb3d0aabe1f58c80d8f8e64da5f7733b8e7a4bf94f3f",
        "https://raw.githubusercontent.com/Mo-Ghani/Sampling/"
        "6a129ef9e9a95bb16390d1ff30f730957ccd74d3/emcee/",
        "https://exoplanetarchive.ipac.caltech.edu/overview/Kepler-10",
        1,
    ),
}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fits", type=Path, default=Path("."))
    parser.add_argument("--out", type=Path, default=Path("."))
    parser.add_argument("--download", action="store_true", help="Fetch missing FITS files")
    args = parser.parse_args()
    SOURCES.update(LATER)
    for key in LATER:
        prepare(key, args.fits, args.out, args.download)
