"""Measure secondary eclipse delay by folding AA Doradus light curves.

Optional cross-check. Run python3 tools/foldlag.py with NumPy installed.
Only the sector 11 photometry is used. All offsets and lags are in seconds.
"""
import argparse
from pathlib import Path

import numpy as np

DAY = 86400
DATA = Path(__file__).resolve().parents[1] / "data" / "aa-dor.csv"


def clock(time, flux):
    """Estimate a rough primary clock using both 80% crossings of each dip."""
    faint = np.flatnonzero(flux < .80)
    groups = np.split(faint, np.flatnonzero(np.diff(time[faint]) > .05) + 1)
    rough = np.array([time[g].mean() for g in groups])
    cycles = np.rint((rough - rough[0]) / np.median(np.diff(rough)))

    def crossing(i, j):
        return time[i] + (time[j] - time[i]) * (.80 - flux[i]) / (flux[j] - flux[i])

    centers = []
    for n, g in zip(cycles, groups):
        i, j = g[0], g[-1]
        if len(g) < 3 or i == 0 or j == len(time) - 1:
            continue
        if max(time[i] - time[i-1], time[j+1] - time[j]) * DAY > 126:
            continue
        centers.append((n, (crossing(i-1, i) + crossing(j+1, j)) / 2))
    period, epoch = np.polyfit(*np.array(centers).T, 1)
    return epoch, period


def fold(time, flux, epoch, period, minutes=18, harmonics=8, trend=False):
    """Collect paired profiles with a separate flux zero point per eclipse."""
    width = minutes * 60
    freq = np.arange(1, harmonics + 1) * np.pi / width
    profiles = []
    for phase in (0, .5):
        orbit = (time - epoch) / period - phase
        n = np.rint(orbit).astype(int)
        t = (orbit - n) * period * DAY
        inside = np.abs(t) < width
        n, t, y = n[inside], t[inside], flux[inside]
        # A shifted cosine is a linear combination of a cosine and a sine.
        angle = np.outer(t, freq)
        columns = [np.cos(angle), np.sin(angle)]
        if trend:
            columns.append(t / width)
        design = np.column_stack(columns + [y])
        groups = {}
        for cycle in np.unique(n):
            rows = design[n == cycle]
            if len(rows) >= 6:
                rows -= rows.mean(axis=0)
                groups[cycle] = len(rows), rows.T @ rows
        profiles.append(groups)
    cycles = np.array(sorted(profiles[0].keys() & profiles[1].keys()))
    counts = [sum(group[i][0] for i in cycles) for group in profiles]
    # Each matrix stores the cross-products for a single eclipse. Weighted
    # sums reproduce a fit to all the samples in a bootstrap draw.
    matrices = np.array([[group[i][1] for i in cycles] for group in profiles])

    def center(matrix):
        """Fit an even profile about a trial center, then refine the center."""
        def loss(shift):
            # Convert each cosine/sine pair to cos(frequency * (t - shift)).
            a = np.diag(np.cos(freq * shift))
            b = np.diag(np.sin(freq * shift))
            transform = np.vstack((a, b))
            if trend:
                transform = np.pad(transform, ((0, 1), (0, 1)))
                transform[-1, -1] = 1
            gram = transform.T @ matrix[:-1, :-1] @ transform
            rhs = transform.T @ matrix[:-1, -1]
            return matrix[-1, -1] - rhs @ np.linalg.solve(gram, rhs)

        # Search within half a cadence of the primary or half-phase clock.
        lo, hi = -60., 60.
        ratio = (5**.5 - 1) / 2
        a, b = hi - ratio * (hi - lo), lo + ratio * (hi - lo)
        left, right = loss(a), loss(b)
        while hi - lo > .0001:
            if left < right:
                hi, b, right = b, a, left
                a = hi - ratio * (hi - lo)
                left = loss(a)
            else:
                lo, a, left = a, b, right
                b = lo + ratio * (hi - lo)
                right = loss(b)
        return (lo + hi) / 2

    def estimate(weights=None):
        if weights is None:
            weights = np.ones(len(cycles))
        primary, secondary = np.einsum('i,aijk->ajk', weights, matrices)
        return center(secondary) - center(primary)

    return cycles, counts, estimate


def bootstrap(cycles, estimate, draws, block):
    """Resample paired cycles within each observing segment, keeping the clock."""
    rng = np.random.default_rng(239)
    parts = np.split(np.arange(len(cycles)), np.flatnonzero(np.diff(cycles) > 1) + 1)
    lags = []
    for _ in range(draws):
        weights = np.zeros(len(cycles), dtype=int)
        for part in parts:
            size = len(part)
            starts = rng.integers(0, size, (size + block - 1) // block)
            ids = ((starts[:, None] + np.arange(block)) % size).ravel()[:size]
            weights[part] = np.bincount(ids, minlength=size)
        lags.append(estimate(weights))
    return np.percentile(lags, [2.5, 97.5]), np.std(lags)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--draws', type=int, default=4000)
    parser.add_argument('--block', type=int, default=8, help='cycles per circular block')
    args = parser.parse_args()
    if args.draws < 1 or not 1 <= args.block <= 37:
        parser.error('Use a positive draw count and a block length from 1 to 37.')
    time, flux = np.loadtxt(DATA, skiprows=1, delimiter=',').T
    epoch, period = clock(time, flux)
    data = time, flux, epoch, period
    cycles, counts, estimate = fold(*data)
    print(f'Primary clock, BTJD {epoch:.9f} + n × {period:.10f} days')
    print(f'{len(cycles)} paired cycles. Samples {counts[0]} and {counts[1]}. Lag {estimate():.3f} s')
    first = cycles <= cycles[np.argmax(np.diff(cycles))]
    for label, mask in [('Before', first), ('After', ~first)]:
        print(f'{label} gap, {mask.sum()} cycles, lag {estimate(mask):.3f} s')
    omit = [estimate(cycles != i) for i in cycles]
    print(f'Leave one cycle out, {min(omit):.3f} to {max(omit):.3f} s')
    sweep = [fold(*data, w, h)[2]() for w in (14, 16, 18, 20, 24) for h in (4, 6, 8, 10, 12)]
    print(f'25 window and harmonic choices, {min(sweep):.3f} to {max(sweep):.3f} s')
    print(f'Allow a linear trend for each profile, {fold(*data, trend=True)[2]():.3f} s')
    (lo, hi), sd = bootstrap(cycles, estimate, args.draws, args.block)
    print(f'{args.draws} draws of {args.block}-cycle blocks, central 95% {lo:.3f} to {hi:.3f} s, SD {sd:.3f} s')
    print('Conditional on the fitted clock, eclipse symmetry and this sector.')


if __name__ == '__main__':
    main()
