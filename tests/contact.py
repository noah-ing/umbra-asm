"""Independent timing check for the AA Doradus two-minute light curve.

Run with Python 3.9+ from the repository root. With --json the only output
is two arrays of [cycle, BTJD] pairs, for comparison with the browser.
"""
import argparse
from bisect import bisect_left, bisect_right
import csv
import json
from math import ceil, floor, sqrt
from statistics import median

# BJD and period in days. Kilkenny (2014) §3 and Baran et al. (2021) §4.
# Only the comparison uses these values. Both fits use the light curve alone.
KILKENNY = (2443196.34924, 0.2615397365)
PRIMARY = (2455681.9153693, 0.2615397323)
SECONDARY = (2455682.046202, 0.261539724)


def midpoint(rows, indices, level):
    """Average two interpolated crossing times, rejecting gaps at either edge."""
    if len(indices) < 3:
        return None
    times = []
    for i, j in ((indices[0] - 1, indices[0]), (indices[-1] + 1, indices[-1])):
        if not 0 <= i < len(rows):
            return None
        t, y = rows[i]
        u, z = rows[j]
        if abs(t - u) * 1440 > 2.1 or not z < level <= y:
            return None
        times.append(t + (u - t) * (level - y) / (z - y))
    return sum(times) / 2


def primary(rows, level=0.80):
    """Group deep samples, estimate spacing and count missed cycles."""
    groups = []
    for i, (t, y) in enumerate(rows):
        if y < level:
            if not groups or t - rows[groups[-1][-1]][0] > 0.05:
                groups.append([])
            groups[-1].append(i)

    # Use rough centers for numbering even if an edge has missing data.
    rough = [sum(rows[i][0] for i in group) / len(group) for group in groups]
    spacing = median(b - a for a, b in zip(rough, rough[1:]))
    events = []
    for center, group in zip(rough, groups):
        cycle = round((center - rough[0]) / spacing)
        t = midpoint(rows, group, level)
        if t is not None:
            events.append((cycle, t))
    return events


def fit(events):
    """Ordinary least squares on integer cycle numbers and BTJD."""
    x = sum(n for n, t in events) / len(events)
    y = sum(t for n, t in events) / len(events)
    period = (sum((n - x) * (t - y) for n, t in events) /
              sum((n - x)**2 for n, t in events))
    return y - x * period, period


def secondary(rows, epoch, period, level=1.01):
    """Look around each half orbit. The index names the preceding primary."""
    times = [t for t, y in rows]
    start = floor((times[0] - epoch) / period)
    end = ceil((times[-1] - epoch) / period)
    events = []
    for n in range(start, end):
        t = epoch + (n + 0.5) * period
        lo = bisect_right(times, t - 13 / 1440)
        hi = bisect_left(times, t + 13 / 1440)
        indices = [i for i in range(lo, hi) if rows[i][1] < level]
        center = midpoint(rows, indices, level)
        if center is not None:
            events.append((n, center))
    return events


def seconds(events, clock, shift=0):
    """Observed minus nearest predicted minimum. Shift is in whole days."""
    bjd, period = clock
    epoch = bjd - 2457000 + shift
    return [(t - (epoch + period * round((t - epoch) / period))) * 86400
            for _, t in events]


def gap_check(rows, events):
    # Retrospective split at the largest sampling gap. Recompute numbering
    # and fit using only earlier points. No catalog ephemeris enters the test.
    split = max(range(1, len(rows)), key=lambda i: rows[i][0] - rows[i-1][0])
    before = primary(rows[:split])
    later = primary(rows[split:])
    assert len(before) == 36 and len(later) == 44
    epoch, period = fit(before)
    predicted = [(round((t - epoch) / period), t) for _, t in later]
    assert before + predicted == events
    errors = [(t - (epoch + n * period)) * 86400 for n, t in predicted]
    result = min(errors), median(errors), max(errors)
    assert [round(x, 2) for x in result] == [-5.03, 3.64, 11.04]
    return result


def sensitivity(rows, clock):
    # Thresholds are fractions of the sector median. Reuse the primary
    # fit to isolate changes in the secondary crossing level.
    a = [median(seconds(primary(rows, level), PRIMARY)) / 60
         for level in (0.70, 0.75, 0.80, 0.85, 0.90)]
    b = [median(seconds(secondary(rows, *clock, level), SECONDARY)) / 60
         for level in (0.995, 1.0, 1.005, 1.01, 1.015, 1.02)]
    bounds = min(a), max(a), min(b), max(b)
    assert [round(x, 3) for x in bounds] == [114.370, 114.387, 114.492, 114.535]
    return bounds


def aliases(prim, sec):
    # Exploratory hypotheses only. Nearby aliases recur because 65 orbits
    # span almost exactly 17 days. Neither epoch is changed in the fit.
    offsets = []
    for days in (2633, 2650, 2667):
        offsets.append((median(seconds(prim, PRIMARY, days)),
                        median(seconds(sec, SECONDARY, days))))
    assert [[round(x, 2) for x in pair] for pair in offsets] == [
        [-7.91, -6.50], [-0.78, 0.59], [6.36, 7.68]]
    return offsets


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--json', action='store_true', help='emit eclipse times only')
    args = parser.parse_args()
    with open("data/aa-dor.csv", newline="") as stream:
        rows = [(float(r["btjd"]), float(r["flux"])) for r in csv.DictReader(stream)]
    assert len(rows) == 15295 and all(a[0] < b[0] for a, b in zip(rows, rows[1:]))
    prim = primary(rows)
    epoch, period = fit(prim)
    sec = secondary(rows, epoch, period)
    assert [n for n, t in prim] == list(range(2, 38)) + list(range(48, 92))
    assert [n for n, t in sec] == list(range(-1, 37)) + list(range(47, 91))
    assert abs(epoch - 1599.9935928835) < 1e-9
    assert abs(period - 0.26153971308) < 1e-10
    rms = sqrt(sum(((t - (epoch + n * period)) * 86400)**2
                   for n, t in prim) / len(prim))
    assert round(rms, 2) == 3.19
    earlier = median(seconds(prim, KILKENNY))
    a = median(seconds(prim, PRIMARY)) / 60
    b = median(seconds(sec, SECONDARY)) / 60
    assert [round(x, 3) for x in (earlier, a, b)] == [2.145, 114.370, 114.513]
    lo, mid, hi = gap_check(rows, prim)
    pmin, pmax, smin, smax = sensitivity(rows, (epoch, period))
    pairs = aliases(prim, sec)

    if args.json:
        print(json.dumps({"primary": prim, "secondary": sec}, separators=(',', ':')))
        return
    print(f"80 primaries, 82 secondaries. P = {period:.10f} d, primary RMS {rms:.2f} s")
    print(f"36 before gap to 44 after. Min / median / max {lo:+.2f} / {mid:+.2f} / {hi:+.2f} s")
    print(f"2014 median {earlier:+.2f} s. 2021 medians {a:+.3f} / {b:+.3f} min")
    print(f"Threshold sweeps {pmin:.3f}–{pmax:.3f} / {smin:.3f}–{smax:.3f} min")
    print("Trial day shifts, primary / secondary median in seconds",
          ", ".join(f"+{d} d {u:+.2f} / {v:+.2f}" for d, (u, v) in zip((2633, 2650, 2667), pairs)))


if __name__ == "__main__":
    main()
