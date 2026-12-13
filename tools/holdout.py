"""Rebuild the Kepler-10 Q2 test set from a pinned Lightkurve 2.6.0 export.

Use --download to get the export. To cross-check the retained readings, pass
--check-mast PATH with the original NASA Q2 FITS from the link in the JSON.
Run beside kepler.py using Python 3.9+.
"""
import argparse
from hashlib import sha256
import json
from math import isfinite
from pathlib import Path
from statistics import median
import struct
from urllib.request import urlopen

from kepler import header


NAME = "kepler10_q2.fits"
DIGEST = "25d6847775396e74afd7590d01c3d6d6634a99501f9eb4e9671276c918faa066"
REPO = "tonmoy004/Exoplanet-Detection-Project"
REV = "2b407fe80c1a31479acd90ef072bfb61e14f7483"
MIRROR = f"https://raw.githubusercontent.com/{REPO}/{REV}/data/{NAME}"
MAST = ("https://mast.stsci.edu/api/v0.1/Download/file?uri=mast:KEPLER/"
        "url/missions/kepler/lightcurves/0119/011904151/kplr011904151-2009259160929_llc.fits")
EXPORTER = "https://github.com/lightkurve/lightkurve/blob/v2.6.0/src/lightkurve/lightcurve.py"


def clean(t, flux, quality):
    return quality == 0 and isfinite(t) and isfinite(flux) and flux > 0


def read_export(fits, download):
    path = fits/NAME
    fetch = download and not path.exists()
    if fetch:
        with urlopen(MIRROR, timeout=60) as response:
            raw = response.read(200_000)
    else:
        raw = path.read_bytes()
    if sha256(raw).hexdigest() != DIGEST:
        raise ValueError(f"Unexpected SHA-256 for {NAME}")
    if fetch:
        fits.mkdir(parents=True, exist_ok=True)
        path.write_bytes(raw)

    # Only this verified export has this layout. Each header fills one FITS
    # block. Columns are TIME, FLUX, FLUX_ERR, CADENCENO, SAP_QUALITY and
    # two centroid coordinates. TIME is already in BKJD. Ignore DATE-OBS.
    rows = []
    for i in range(4075):
        t, flux, cadence, quality = struct.unpack_from(">df4xii", raw, 5760+40*i)
        if clean(t, flux, quality):
            rows.append((t, flux, cadence))
    return rows


def check_mast(path, rows):
    """Compare times, fluxes and cadence IDs against a local original Q2 file."""
    raw = path.read_bytes()
    primary, offset = header(raw, 0)
    table, offset = header(raw, offset)
    if (primary["KEPLERID"], primary["QUARTER"], primary["DATA_REL"],
        table["NAXIS1"], table["TTYPE1"], table["TTYPE3"], table["TTYPE8"],
        table["TTYPE10"]) != ("11904151", "2", "25", "100", "TIME", "CADENCENO",
                              "PDCSAP_FLUX", "SAP_QUALITY"):
        raise ValueError("Expected the original Kepler-10 Q2 DR25 long cadence file")
    original = []
    for i in range(int(table["NAXIS2"])):
        t, cadence, flux, quality = struct.unpack_from(">d4xi16xf4xi", raw, offset+100*i)
        if clean(t, flux, quality):
            original.append((t, flux, cadence))
    # Lightkurve round-trips BKJD through an astropy.time.Time object.
    if len(original) != len(rows) or any(
        a[1:] != b[1:] or abs(a[0]-b[0]) > 1e-8 for a, b in zip(original, rows)
    ):
        raise ValueError("Export differs from the original retained readings")
    print(f"Verified {len(rows)} Q2 measurements against NASA DR25")


def build(args):
    rows = read_export(args.fits, args.download)
    if args.check_mast:
        check_mast(args.check_mast, rows)
    origin = rows[0][0]
    baseline = median(flux for _, flux, _ in rows)
    csv = ("time_days,flux\n" + "".join(
        f"{t-origin:.8f},{flux/baseline:.9f}\n" for t, flux, _ in rows)).encode("ascii")
    info = {
        "source": "NASA Kepler Q2 measurements via an unofficial Lightkurve 2.6.0 export",
        "credit": "NASA's Science Mission Directorate funded the Kepler mission.",
        "license": "Public domain (Kepler mission data)",
        "license_url": "https://registry.opendata.aws/mast-kepler/",
        "product": NAME,
        "mast": MAST,
        "mirror": MIRROR,
        "export_recipe": f"https://github.com/{REPO}/blob/{REV}/scripts/download_data.py",
        "flux_default": "https://lightkurve.github.io/lightkurve/reference/api/lightkurve.SearchResult.download.html",
        "time_column": EXPORTER+"#L2654-L2658",
        "date_header": EXPORTER+"#L3688",
        "fits_sha256": DIGEST,
        "csv_sha256": sha256(csv).hexdigest(),
        "kic": 11904151,
        "quarter": 2,
        "mode": "long cadence",
        "ra_deg": 285.679391,
        "dec_deg": 50.2413,
        "export_samples": 4075,
        "samples": len(rows),
        "span_days": round(rows[-1][0]-origin, 8),
        "time_origin_bkjd": round(origin, 10),
        "bkjd_definition": "BJD_TDB minus 2454833.0",
        "median_flux_electrons_per_second": baseline,
        "method": "The export uses Lightkurve's default flux (PDCSAP) and quality mask. "
                  "Retain finite TIME and finite positive FLUX with SAP_QUALITY=0. "
                  "Subtract the first retained time and divide flux by its retained median.",
        "caveat": "The FITS hash identifies the export. The MAST link points to the "
                  "corresponding mission file. Ignore DATE-OBS, where the exporter added "
                  "the BKJD offset twice. The separate TIME column stores BKJD correctly.",
    }
    args.out.mkdir(parents=True, exist_ok=True)
    (args.out/"kepler-10-q2.csv").write_bytes(csv)
    (args.out/"kepler-10-q2.json").write_bytes((json.dumps(info, indent=2)+"\n").encode())
    print(f"Kepler-10 Q2, {len(rows)} samples, {info['span_days']:.5f} days")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fits", type=Path, default=Path("."))
    parser.add_argument("--out", type=Path, default=Path("."))
    parser.add_argument("--download", action="store_true", help="Fetch the export if missing")
    parser.add_argument("--check-mast", type=Path, help="Compare with the original NASA FITS")
    build(parser.parse_args())
