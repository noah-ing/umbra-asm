"""Check two printed AA Dor clocks without fitting or folding the data.

python3 tests/timing.py                    # bundled normalized CSV
python3 tests/timing.py path/to/nine       # also inspect the pinned FITS file
"""
import csv
from hashlib import sha256
import json
from math import isfinite
from pathlib import Path
from statistics import median
from struct import unpack_from
import sys

# Primary minima. BJD and days. See docs/timing.md for sources.
CLOCKS = [
    ("Kilkenny 2014", 2443196.34924,   0.2615397365),
    ("Baran et al. 2021", 2455681.9153693, 0.2615397323),
]


def minima(rows, threshold):
    """Separate groups of faint measurements by a 72-minute gap."""
    cut = threshold * median(y for t, y in rows)
    groups = []
    for t, y in rows:
        if y >= cut:
            continue
        if not groups or t - groups[-1][-1][0] > 0.05:
            groups.append([])
        groups[-1].append((t, y))
    return [min(group, key=lambda p: p[1])[0] for group in groups]


def residual(t, epoch, period):
    # Keep timestamps in BTJD. Positive means later than the printed clock.
    reference = epoch - 2457000
    cycle = round((t - reference) / period)
    return (t - (reference + cycle * period)) * 1440


def check(label, rows, expected):
    assert len(rows) == 15295
    times = minima(rows, 0.80)
    assert len(times) == 82
    for fraction in (0.75, 0.85, 0.90):
        assert minima(rows, fraction) == times
    for (name, epoch, period), target in zip(CLOCKS, expected):
        delta = [residual(t, epoch, period) for t in times]
        result = [round(x, 2) for x in (min(delta), median(delta), max(delta))]
        print(label, name, len(delta), 'minima. Min / median / max in minutes', result)
        assert result == target
    return times


def raw(directory):
    # This second reader is for one exact FITS product only. The SHA-256
    # check precedes the fixed offsets. Ignore the entire browser pipeline.
    info = json.loads(Path("data/tess-sample.json").read_text())
    record = next(f for f in info["files"] if f["tic"] == 425064757)
    buf = (directory / record["product"]).read_bytes()
    if sha256(buf).hexdigest() != record["sha256"]:
        raise ValueError("Unexpected FITS file")
    cards = [buf[n:n+80].decode("ascii") for n in range(5760, 19200, 80)]
    hdr = {s[:8].strip(): s[10:].split("/")[0].strip().strip("'").strip()
           for s in cards if s[8] == "="}
    assert hdr["TIMESYS"] == "TDB" and int(hdr["BJDREFI"]) == 2457000
    assert float(hdr["BJDREFF"]) == 0 and float(hdr["TIMEPIXR"]) == 0.5
    assert hdr["NAXIS1"] == "100" and hdr["NAXIS2"] == "19527"
    assert [hdr["TTYPE"+i] for i in ("1", "4", "8", "10")] == [
        "TIME", "SAP_FLUX", "PDCSAP_FLUX", "QUALITY"]
    sap, pdc = [], []
    for i in range(19527):
        t, s, y, flag = unpack_from(">d8xf12xf4xi", buf, 20160 + i * 100)
        if flag == 0 and isfinite(t):
            for channel, flux in ((sap, s), (pdc, y)):
                if isfinite(flux) and flux > 0:
                    channel.append((t, flux))
    return sap, pdc


def ground():
    # Kilkenny (2014), Table 1. Times are BJD - 2440000, not BTJD.
    timings = [15867.42638, 15938.30368, 16373.24428, 16573.58372,
               16687.35348, 16691.27657, 16715.33824]
    expected = [[-0.02, 0.03, 0.05], [114.25, 114.31, 114.34]]
    for (name, epoch, period), target in zip(CLOCKS, expected):
        delta = [residual(t - 17000, epoch, period) for t in timings]
        result = [round(x, 2) for x in (min(delta), median(delta), max(delta))]
        print("Ground", name, "7 minima. Min / median / max in minutes", result)
        assert result == target


if __name__ == "__main__":
    ground()
    expected_pdc = [[-3.26, -0.43, 2.89], [111.08, 113.90, 117.22]]
    with open("data/aa-dor.csv", newline="") as stream:
        rows = [(float(r["btjd"]), float(r["flux"])) for r in csv.DictReader(stream)]
    selected = check("CSV", rows, expected_pdc)
    if len(sys.argv) > 1:
        sap, pdc = raw(Path(sys.argv[1]))
        full = check("PDCSAP", pdc, expected_pdc)
        assert max(abs(a - b) for a, b in zip(full, selected)) < 5.01e-10
        check("SAP", sap, [[-3.45, -0.36, 3.01], [110.89, 113.98, 117.34]])
