"""Rebuild UMBRA's two public NASA Kepler light curves using Python 3.9+.

Run 'python3 kepler.py --fits DIR --out DIR'. Place the original FITS files in
DIR first or add --download to fetch missing inputs. Only the named DR25 files
are supported. Source hashes are checked before any FITS bytes are decoded.
"""
import argparse
from hashlib import sha256
import json
from math import isfinite
from pathlib import Path
from statistics import mean, median
import struct
from urllib.request import urlopen


SOURCES = {
    "hat-p-7": (
        "kplr010666592-2009131110544_slc.fits",
        "b648bf31893ab3eca26260d6c3077ac0e650b712823ae1134381d356fdf64cba",
        "https://raw.githubusercontent.com/astropy/astropy-data/"
        "268364ef8954367a4d3defadd6bf5fc8b1445542/timeseries/",
        "https://exoplanetarchive.ipac.caltech.edu/overview/HAT-P-7",
        5,
    ),
    "kepler-10": (
        "kplr011904151-2009166043257_llc.fits",
        "a47542bd31fa92111f280a29885f6fbe860f0956012b442f780ca6d2cc3a19c6",
        "https://raw.githubusercontent.com/D4san/ML-CPlanetarias/"
        "3a900866c94ec7fce224b718ab7c84e1f04ddbf9/src/data/s03/",
        "https://exoplanetarchive.ipac.caltech.edu/overview/Kepler%2010b",
        1,
    ),
}


def header(data, pos):
    # FITS header cards are 80 bytes with padding to a 2880-byte boundary.
    cards = {}
    while True:
        card = data[pos:pos+80].decode("ascii")
        pos += 80
        if card[:8] == "END     ":
            return cards, ((pos+2879)//2880)*2880
        if card[8:10] == "= ":
            field = card[10:].strip()
            value = field.split("'")[1].strip() if field[0] == "'" else field.split()[0]
            cards[card[:8].strip()] = value


def prepare(key, fits, out, download):
    name, digest, mirror, reference, width = SOURCES[key]
    kic = name[4:13]
    uri = f"mast:KEPLER/url/missions/kepler/lightcurves/{kic[:4]}/{kic}/{name}"
    path = fits/name
    fetch = not path.exists() and download
    if fetch:
        with urlopen(mirror+name, timeout=60) as response:
            data = response.read(2_000_000)
    else:
        data = path.read_bytes()
    if sha256(data).hexdigest() != digest:
        raise ValueError(f"Unexpected SHA-256 for {name}")
    if fetch:
        fits.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    primary, offset = header(data, 0)
    table, offset = header(data, offset)
    # Kepler DR25 stores these columns at offsets 0, 32, 40 in a 100-byte row.
    if (table["NAXIS1"], table["TTYPE1"], table["TTYPE8"], table["TTYPE10"]) != (
            "100", "TIME", "PDCSAP_FLUX", "SAP_QUALITY"):
        raise ValueError("Unexpected input schema")
    total = int(table["NAXIS2"])
    rows = [struct.unpack_from(">d24xf4xi", data, offset+100*i) for i in range(total)]
    usable, bins = [], []
    for start in range(0, total, width):
        # Keep native bin boundaries. Never splice together samples across gaps.
        group = [(t, f) for t, f, q in rows[start:start+width]
                 if q == 0 and isfinite(t) and isfinite(f) and f > 0]
        usable.extend(f for _, f in group)
        if len(group) > width//2:
            bins.append(tuple(mean(field) for field in zip(*group)))
    t0 = bins[0][0]
    baseline = median(usable)
    csv = "time_days,flux\n" + "".join(
        f"{t-t0:.8f},{f/baseline:.9f}\n" for t, f in bins)
    out.mkdir(parents=True, exist_ok=True)
    (out/f"{key}.csv").write_bytes(csv.encode("ascii"))
    info = {
        "source": "NASA Ames Research Center / Kepler DR25 via MAST",
        "credit": "NASA's Science Mission Directorate funded the Kepler mission.",
        "license": "Public domain (Kepler mission data)",
        "license_url": "https://registry.opendata.aws/mast-kepler/",
        "product": name,
        "mast": "https://mast.stsci.edu/api/v0.1/Download/file?uri="+uri,
        "mirror": mirror+name,
        "fits_sha256": digest,
        "csv_sha256": sha256(csv.encode("ascii")).hexdigest(),
        "catalog": reference,
        "kic": int(kic),
        "quarter": int(primary["QUARTER"]),
        "mode": primary["OBSMODE"],
        "start_utc": table["DATE-OBS"],
        "end_utc": table["DATE-END"],
        "ra_deg": float(primary["RA_OBJ"]),
        "dec_deg": float(primary["DEC_OBJ"]),
        "raw_samples": total,
        "quality_zero_valid_samples": len(usable),
        "samples": len(bins),
        "bin_cadences": width,
        "min_valid_per_bin": width//2 + 1,
        "span_days": round(bins[-1][0]-t0, 8),
        "time_origin_bkjd": round(t0, 10),
        "bkjd_definition": "BJD_TDB minus 2454833.0",
        "median_pdcsap_electrons_per_second": baseline,
        "method": "Arithmetic means of finite TIME and positive finite PDCSAP_FLUX "
                  "with SAP_QUALITY=0 in fixed, non-overlapping row groups. Times "
                  "relative to first surviving bin. Flux divided by median of all "
                  "usable unbinned fluxes. No interpolation, clipping or detrending.",
    }
    (out/f"{key}.json").write_bytes((json.dumps(info, indent=2)+"\n").encode())
    print(f"{key}: {len(bins)} samples, {info['span_days']:.5f} days")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fits", type=Path, default=Path("."))
    parser.add_argument("--out", type=Path, default=Path("."))
    parser.add_argument("--download", action="store_true")
    args = parser.parse_args()
    for key in SOURCES:
        prepare(key, args.fits, args.out, args.download)
