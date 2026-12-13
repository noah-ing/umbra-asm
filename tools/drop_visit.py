"""Leave out every filter from one visit together, conditional on the fixed geometry."""
from pathlib import Path
from fit_event import fit, load, score
from math import sqrt


def drop_visits(rows):
    for day in sorted({r['date'] for r in rows}):
        keep = [r for r in rows if r['date'] != day]
        test = [r for r in rows if r['date'] == day]
        m0, m1 = fit(keep, False), fit(keep, True)
        yield dict(date=day, count=len(test), theta=m1['theta'],
                   linear=score(test, m0)['rms'], lens=score(test, m1)['rms'])


if __name__ == '__main__':
    data = list(load(Path(__file__).resolve().parents[1] / 'data' / 'OB110462.csv'))
    runs = list(drop_visits(data))
    for item in runs:
        print('{date}   linear {linear:.4f}   lens {lens:.4f}   radius {theta:.4f}'.format(**item))
    for key in ['linear', 'lens']:
        pooled = sqrt(sum(r[key]**2*r['count'] for r in runs) / len(data))
        print(f'{key} pooled 2D RMS {pooled:.4f} mas')
    print('Visits with lower prediction error for lens model',
          sum(r['lens'] < r['linear'] for r in runs), 'of', len(runs))
