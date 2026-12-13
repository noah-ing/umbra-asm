#!/usr/bin/env python3
"""A conditional astrometric replay of OB110462. Python 3.8+, standard library.

python3 tools/fit_event.py > data/event.json
Input and attribution are in OB110462.csv and event.md. The astrometric fit
uses no measured brightness or late-epoch parameters to infer the ring radius.
"""
import csv
import json
from math import radians, sin, cos, sqrt, log10
from pathlib import Path

# Sahu et al. (2022), Table 5. These are *heliocentric* parameters.
T0, TE, U0, PA, PIE = 2455765.00, 270.7, 0.0422, 342.5, 0.0894
PIS = 1 / 5.9  # mas, adopted distance in kpc, their section 9.2
RA = radians(15 * (17 + 51/60 + 40.208/3600))
DEC = radians(-(29 + 53/60 + 26.50/3600))


def earth(hjd):
    """Earth's heliocentric displacement in the target tangent plane, AU.
    USNO approximate solar coordinates, using HJD for JD at this accuracy.
    """
    d = hjd - 2451545.0
    g = radians(357.529 + 0.98560028*d)
    lon = radians(280.459 + 0.98564736*d + 1.915*sin(g) + 0.020*sin(2*g))
    eps = radians(23.439 - 0.00000036*d)
    r = 1.00014 - 0.01671*cos(g) - 0.00014*cos(2*g)
    x, y, z = -r*cos(lon), -r*sin(lon)*cos(eps), -r*sin(lon)*sin(eps)
    return [-x*sin(RA) + y*cos(RA), -(x*cos(RA) + y*sin(RA))*sin(DEC) + z*cos(DEC)]


def geometry(hjd, source_parallax=PIS):
    """Source minus lens. Source velocity is opposite the lens position angle."""
    e, n = earth(hjd)
    ve, vn = -sin(radians(PA)), -cos(radians(PA))
    tau = (hjd - T0) / TE
    ue = ve*tau + U0*vn + PIE*e
    un = vn*tau - U0*ve + PIE*n
    u2 = ue*ue + un*un
    return dict(years=(hjd-T0)/365.25,
                parallax=[-source_parallax*e, -source_parallax*n],
                shift=[ue/(u2+2), un/(u2+2)],
                magnification=(u2+2)/sqrt(u2*(u2+4)))


def load(path, source_parallax=PIS):
    with path.open(newline='', encoding='utf-8') as stream:
        for r in csv.DictReader(stream):
            t = float(r['hjd'])
            yield dict(date=r['date'], hjd=t, band=r['filter'],
                       measured=[float(r['east']), float(r['north'])],
                       sigma=[float(r['east_err']), float(r['north_err'])],
                       mag=float(r['mag']), magErr=float(r['mag_err']),
                       **geometry(t, source_parallax))


def line(t, y, w):
    """Weighted intercept and slope for y = a + b*t."""
    wt = sum(w)
    mt = sum(p*q for p, q in zip(w, t)) / wt
    my = sum(p*q for p, q in zip(w, y)) / wt
    b = sum(p*(x-mt)*(v-my) for p, x, v in zip(w, t, y))
    b /= sum(p*(x-mt)**2 for p, x in zip(w, t))
    return my - b*mt, b


def fit(rows, lens):
    """Regress out a separate line in each axis before fitting one shared scale."""
    t = [r['years'] for r in rows]
    tracks = []
    numerator = denominator = 0
    for j in range(2):
        y = [r['measured'][j] - r['parallax'][j] for r in rows]
        s = [r['shift'][j] for r in rows]
        w = [1/r['sigma'][j]**2 for r in rows]
        a, b = line(t, y, w)
        c, d = line(t, s, w)
        tracks.append((a, b, c, d))
        for time, position, shift, weight in zip(t, y, s, w):
            q = shift - c - d*time
            numerator += weight*q*(position - a - b*time)
            denominator += weight*q*q
    theta = numerator/denominator if lens else 0
    return dict(origin=[a - theta*c for a, b, c, d in tracks],
                motion=[b - theta*d for a, b, c, d in tracks],
                theta=theta, thetaSE=denominator**-0.5 if lens else None)


def prediction(row, model):
    return [model['origin'][j] + model['motion'][j]*row['years']
            + row['parallax'][j] + model['theta']*row['shift'][j] for j in range(2)]


def score(rows, model):
    """RMS is per 2D measurement. Chi-square is a diagonal, in-sample diagnostic."""
    sq = chi = 0
    for row in rows:
        for y, mu, sig in zip(row['measured'], prediction(row, model), row['sigma']):
            sq += (y-mu)**2
            chi += ((y-mu)/sig)**2
    return dict(rms=sqrt(sq/len(rows)), chi2=chi)


def photometry(rows):
    """Fit a single baseline magnitude per band. Assume no blended light."""
    baseline = {}
    for band in ('F606W', 'F814W'):
        weighted = weight = 0
        for r in rows:
            if r['band'] == band:
                w = 1/r['magErr']**2
                weighted += w*(r['mag'] + 2.5*log10(r['magnification']))
                weight += w
        baseline[band] = weighted / weight
    return baseline


def report(path, source_parallax=PIS):
    rows = list(load(path, source_parallax))
    train = [r for r in rows if r['date'] < '2021']
    test = [r for r in rows if r['date'] >= '2021']
    assert (len(rows), len(train), len(test)) == (21, 16, 5)
    result = dict(rows=rows, fixed=dict(t0=T0, tE=TE, u0=U0, pa=PA, piE=PIE,
                                        piS=source_parallax))
    for name, sample in [('full', rows), ('early', train)]:
        result[name] = dict(baseline=photometry(sample))
        for key in ('linear', 'lens'):
            model = fit(sample, key == 'lens')
            model.update(score(sample, model))
            model['dof'] = 2*len(sample) - (5 if key == 'lens' else 4)
            if name == 'early':
                model['holdoutRMS'] = score(test, model)['rms']
            result[name][key] = model
    return result


if __name__ == '__main__':
    event = report(Path(__file__).resolve().parents[1] / 'data' / 'OB110462.csv')
    print(json.dumps(event, separators=(',', ':'), allow_nan=False))
