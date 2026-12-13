"""Rebuild the two-minute LP 310-34 light curve from one pinned TESS product."""
import argparse
from hashlib import sha256
import json
from math import isfinite
from pathlib import Path
from statistics import median
from struct import iter_unpack
from urllib.request import urlopen

NAME = "tess2019357164649-s0020-0000000461654150-0165-s_lc.fits"
SHA = "aa6dd2b7c1d881895d1cf223502455b39d5da218c3c2ef8abe5e14dd95540c3d"
MIRROR = ("https://raw.githubusercontent.com/pedromasb/flaring-MDwarfs/"
          "aa8d44599809b63d2df871da5664368a5e59ea77/data/TESS/" + NAME)
COLUMNS = ["time_days", "pdcsap", "sap", "sap_bkg", "mom_centr1", "mom_centr2"]
PLACES = [7, 7, 7, 5, 5, 5]


def header(data, start):
    # Read the known FITS product only, after checking its SHA-256.
    fields = {}
    for i in range(start, len(data), 80):
        card = data[i:i+80].decode("ascii")
        if card[:8] == "END     ":
            return fields, (i+80+2879)//2880*2880
        if card[8:10] == "= ":
            v = card[10:].strip()
            fields[card[:8].strip()] = v.split("'")[1].strip() if v.startswith("'") else v.split()[0]
    raise ValueError("Missing FITS header terminator")


def prepare(fits, out, download):
    path = fits / NAME
    fetch = download and not path.exists()
    if fetch:
        with urlopen(MIRROR, timeout=60) as response:
            data = response.read(2_000_000)
    else:
        data = path.read_bytes()
    if sha256(data).hexdigest() != SHA:
        raise ValueError("Unexpected SHA-256 for " + NAME)
    if fetch:
        fits.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)

    p, start = header(data, 0)
    h, start = header(data, start)
    indices = [1, 4, 6, 8, 10, 15, 17]
    names = ["TIME", "SAP_FLUX", "SAP_BKG", "PDCSAP_FLUX", "QUALITY", "MOM_CENTR1", "MOM_CENTR2"]
    if h["NAXIS1"] != "100" or [h[f"TTYPE{i}"] for i in indices] != names:
        raise ValueError("Unexpected TESS table")
    raw = int(h["NAXIS2"])
    rows, clear = [], 0
    # Offsets 0, 16, 24, 32, 40, 68 and 80 in each 100-byte big-endian record.
    for t, sap, bkg, pdc, flag, x, y in iter_unpack(">d8xf4xf4xf4xi24xd4xd12x", data[start:start+100*raw]):
        if flag == 0:
            clear += 1
            if isfinite(t) and isfinite(pdc) and pdc > 0:
                rows.append((t, pdc, sap, bkg, x, y))
    origin = rows[0][0]
    mp, ms = (median(r[i] for r in rows if isfinite(r[i])) for i in (1, 2))
    lines = [",".join(COLUMNS)]
    for t, pdc, sap, bkg, x, y in rows:
        values = (t-origin, pdc/mp, sap/ms, bkg, x, y)
        lines.append(",".join(f"{v:.{d}f}" if isfinite(v) else "" for v, d in zip(values, PLACES)))
    csv = ("\n".join(lines)+"\n").encode("ascii")
    info = {
        "source": "NASA Ames Research Center, TESS SPOC via MAST",
        "credit": "NASA's Science Mission Directorate funded the TESS mission.",
        "license": "Public domain (TESS mission data). Attribution required for refereed papers.",
        "license_url": "https://registry.opendata.aws/mast-tess/",
        "product": NAME, "fits_sha256": SHA, "csv_sha256": sha256(csv).hexdigest(),
        "mast": "https://mast.stsci.edu/api/v0.1/Download/file?uri=mast:TESS/product/" + NAME,
        "mirror": MIRROR, "mirror_credit": "Mas-Buitrago et al. (2025)",
        "paper": "https://www.aanda.org/articles/aa/pdf/2025/03/aa52387-24.pdf",
        "target": "LP 310-34", "tic": int(p["TICID"]), "sector": int(p["SECTOR"]),
        "camera": int(p["CAMERA"]), "ccd": int(p["CCD"]), "tess_mag": float(p["TESSMAG"]),
        "data_release": int(p["DATA_REL"]), "pipeline": p["PROCVER"],
        "start_utc": p["DATE-OBS"], "end_utc": p["DATE-END"], "frame": p["RADESYS"],
        "ra_deg": float(p["RA_OBJ"]), "dec_deg": float(p["DEC_OBJ"]),
        "coordinate_note": "RA and Dec from the primary header. The LIGHTCURVE extension gives a different RA.",
        "lightcurve_ra_deg": float(h["RA_OBJ"]), "lightcurve_dec_deg": float(h["DEC_OBJ"]),
        "crowdsap": float(h["CROWDSAP"]), "flfrcsap": float(h["FLFRCSAP"]),
        "cadence_seconds": round(float(h["TIMEDEL"])*86400), "raw_samples": raw,
        "quality_zero_samples": clear, "samples": len(rows), "span_days": rows[-1][0]-origin,
        "time_origin_btjd": origin, "btjd_definition": "BJD_TDB minus 2457000.0",
        "median_pdcsap_electrons_per_second": mp, "median_sap_electrons_per_second": ms,
        "columns": COLUMNS, "units": ["days", "relative", "relative", "e-/s", "pixel", "pixel"],
        "decimal_places": PLACES, "missing": "Empty field",
        "method": "Keep QUALITY=0, finite TIME and finite positive PDCSAP_FLUX. Subtract the first "
                  "retained TIME. Divide PDCSAP_FLUX and SAP_FLUX separately by their finite medians "
                  "among retained rows. Preserve SAP_BKG and moment centroids in detector units. "
                  "No additional clipping, detrending, binning or gap filling.",
    }
    out.mkdir(parents=True, exist_ok=True)
    (out/"lp-310-34.csv").write_bytes(csv)
    (out/"lp-310-34.json").write_bytes((json.dumps(info, indent=2)+"\n").encode())
    print(f"LP 310-34: {len(rows)} samples, {info['span_days']:.5f} days")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fits", type=Path, default=Path("."))
    parser.add_argument("--out", type=Path, default=Path("."))
    parser.add_argument("--download", action="store_true", help="Fetch the missing FITS input")
    args = parser.parse_args()
    prepare(args.fits, args.out, args.download)
