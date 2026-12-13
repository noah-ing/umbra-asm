"""Extract a guided stack of Kepler-90 i's predicted transits, Python 3.9+.

Keep this file beside kepler.py. The published ephemeris is an explicit input.
This is a replay of part of the data, not a search or a trained classifier.
"""
import argparse
from hashlib import sha256
import json
from math import isfinite
from pathlib import Path
from statistics import mean, median, stdev
import struct
from urllib.request import urlopen

from kepler import header


# Shallue & Vanderburg (2018), "New Planet Parameters", arXiv:1712.05044.
PERIOD, EPOCH, DURATION = 14.44912, 811.3488, 2.80  # days, BKJD, hours
MIRROR = ("https://raw.githubusercontent.com/google-research/exoplanet-ml/"
          "134f3875e1b2b3df6165bdaaac24f9e7cea344a4/"
          "exoplanet-ml/light_curve/test_data/0114/011442793/")
MAST = ("https://mast.stsci.edu/api/v0.1/Download/file?uri=mast:KEPLER/"
        "url/missions/kepler/lightcurves/0114/011442793/")
FILES = {
    "2009350155506": "e323c22b263ba59e900d9b15d773e81e05f30a7a3036e53145f6374af48d16e3",
    "2010009091648": "d3c06911b54172fcf6e5117a7a854cb5917827b27cafb41b0d06ae68eca73e98",
    "2010174085026": "4a93dc2c3633501b05ca199d6d8c8c9de7368770848f2cbe60bb471c95e2fd68",
}


def build(fits, out, download):
    quarters, by_cycle, windows = [], {}, []
    for stamp, digest in FILES.items():
        name = f"kplr011442793-{stamp}_llc.fits"
        path = fits/name
        fetch = download and not path.exists()
        if fetch:
            with urlopen(MIRROR+name, timeout=60) as response:
                raw = response.read(1_000_000)
        else:
            raw = path.read_bytes()
        if sha256(raw).hexdigest() != digest:
            raise ValueError(f"Unexpected SHA-256 for {name}")
        if fetch:
            fits.mkdir(parents=True, exist_ok=True)
            path.write_bytes(raw)

        primary, start = header(raw, 0)
        table, start = header(raw, start)
        quarter = int(primary["QUARTER"])
        total = int(table["NAXIS2"])
        valid = 0
        # Only these three hash-checked DR25 FITS products use this reader.
        for i in range(total):
            t, flux, flag = struct.unpack_from(">d24xf4xi", raw, start+100*i)
            if flag != 0 or not isfinite(t) or not isfinite(flux) or flux <= 0:
                continue
            valid += 1
            cycle = round((t-EPOCH)/PERIOD)
            dt = (t-(EPOCH+cycle*PERIOD))*24
            if abs(dt) <= 12:
                by_cycle.setdefault((cycle, quarter), []).append((dt, flux))
        quarters.append(dict(quarter=quarter, product=name, raw_samples=total,
                             valid_samples=valid, fits_sha256=digest,
                             mirror=MIRROR+name, mast=MAST+name))

    for (cycle, quarter), rows in sorted(by_cycle.items()):
        side = [f for dt, f in rows if abs(dt) >= 2]
        if len(side) < 6 or sum(abs(dt) <= DURATION/2 for dt, _ in rows) < 2:
            continue
        baseline = median(side)
        curve = [[round(dt, 6), round((f/baseline-1)*1e6, 3)] for dt, f in rows]
        windows.append(dict(cycle=cycle, quarter=quarter,
                            center_bkjd=round(EPOCH+cycle*PERIOD, 6),
                            baseline_electrons_per_second=baseline, points=curve))

    output = dict(
        target="Kepler-90 i", kic=11442793, period_days=PERIOD,
        epoch_bkjd=EPOCH, duration_hours=DURATION,
        bkjd_definition="BJD_TDB minus 2454833.0",
        ephemeris="Shallue & Vanderburg (2018), New Planet Parameters",
        paper="https://arxiv.org/abs/1712.05044",
        catalog="https://exoplanetarchive.ipac.caltech.edu/overview/kepler-90",
        credit="NASA Ames Kepler DR25, funded by NASA's Science Mission Directorate, via MAST. FITS mirrors from Google Research.",
        license="Public domain (Kepler mission data)",
        license_url="https://registry.opendata.aws/mast-kepler/",
        method="Finite TIME and finite positive PDCSAP_FLUX with SAP_QUALITY=0. Keep "
               "observations within 12 h of a predicted transit center, requiring "
               "at least two samples within 1.4 h and six samples 2 to 12 h away. "
               "Divide each window by the median flux 2 to 12 h from its center.",
        units=["hours from predicted center", "1e6 times (flux / local median - 1)"],
        quarters=quarters,
        windows=windows,
    )
    out.mkdir(parents=True, exist_ok=True)
    (out/"kepler-90i.json").write_bytes((json.dumps(output, separators=(",", ":"))+"\n").encode())
    dips = [[-y for x, y in w["points"] if abs(x) <= DURATION/2] for w in windows]
    pool = [value for group in dips for value in group]
    side = [y for w in windows for x, y in w["points"] if abs(x) >= 2]
    print(f"{len(windows)} windows, {len(pool)} in-transit points")
    print(f"Mean depth per point {mean(pool):.2f} ppm, per window {mean(map(mean,dips)):.2f} ppm")
    print(f"Sideband standard deviation {stdev(side):.2f} ppm")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fits", type=Path, default=Path("."))
    parser.add_argument("--out", type=Path, default=Path("."))
    parser.add_argument("--download", action="store_true", help="Fetch missing FITS files")
    args = parser.parse_args()
    build(args.fits, args.out, args.download)
