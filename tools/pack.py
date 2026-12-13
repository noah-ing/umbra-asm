"""Build a no-dependency browser edition. Run from the repository root."""
import argparse
from base64 import b64encode
import csv
import json
from math import degrees
from pathlib import Path

from cinema import KEYS
from probe import annotated
from fit_event import RA, DEC

home = 'https://github.com/noah-ing/umbra-asm'
code = Path('web')
data = Path('data')


def encode(path):
    return b64encode(path.read_bytes()).decode('ascii')


def observations(name):
    with (data/(name+'.csv')).open() as stream:
        return [[float(p['time_days']), float(p['flux'])] for p in csv.DictReader(stream)]


def text(path):
    return path.read_text(encoding='utf-8')


def build(offline):
    def scripts(*paths):
        return '\n'.join(text(code/(path+'.js')) for path in paths)

    bank = {k: encode(Path('build')/(k+'.wasm')) for k in ('optics','transit','forest','pulse','contact','blocks')}
    bank.update({k: json.loads(text(data/(k+'.json'))) for k in ('stars','lines','event')})
    # Stellar coordinates as recorded in RA_OBJ and DEC_OBJ of the original
    # Kepler products. The Hubble field uses the published source position.
    star = json.loads(text(data/'lp-310-34.json'))
    # Keep the full two-minute series. Linear order survives missing samples.
    # Background and centroid diagnostics remain in the source CSV.
    with (data/'lp-310-34.csv').open() as stream:
        bank['tess'] = dict(origin=star['time_origin_btjd'],
                            rows=[[float(r['time_days']),float(r['pdcsap'])]
                                  for r in csv.DictReader(stream)])
    with (data/'aa-dor.csv').open() as stream:
        bank['binary'] = [[float(r['btjd']),float(r['flux'])] for r in csv.DictReader(stream)]
    with (data/'ground.csv').open() as stream:
        bank['ground'] = [[r['source'], float(r['bjd'])-2457000, float(r['error_days'])]
                          for r in csv.DictReader(stream)]
    bank['program'] = annotated()
    bank['recorder'] = encode(Path('build/recorder.wasm'))
    bank['nine'] = json.loads(text(data/'windows.json'))
    bank['sun'] = ('data:image/jpeg;base64,'+encode(Path('docs/photosphere.jpg'))
                   if offline else 'photosphere.jpg')
    bank['fields'] = [
        ('kepler-10', 'Kepler-10', 'KIC 11904151', 285.679391, 50.241300),
        ('hat-p-7', 'HAT-P-7', 'KIC 10666592', 292.247280, 47.969519),
        ('kepler-90i', 'Kepler-90', 'KIC 11442793', 284.433491, 49.305160),
        ('hubble', 'OGLE-2011-BLG-0462', 'MOA-2011-BLG-191', degrees(RA), degrees(DEC)),
        ('tess',star['target'],'TIC '+str(star['tic']),star['ra_deg'],star['dec_deg']),
    ]
    bank.update(home=home, camera=KEYS, k10=observations('kepler-10'), hat=observations('hat-p-7'),
                stack=json.loads(text(data/'kepler-90i.json')))
    bank['quarters'] = {}
    for q,key in [('first','kepler-10'), ('intervening','kepler-10-q2'), ('later','kepler-10-q6')]:
        meta = json.loads(text(data/(key+'.json')))
        bank['quarters'][q] = dict(origin=meta['time_origin_bkjd'], number=meta['quarter'])
        if q!='first':
            bank['quarters'][q]['rows'] = observations(key)
    bank['sound'] = 'five-transits.m4a'
    if offline:
        bank['sound'] = 'data:audio/mp4;base64,'+encode(Path('docs')/bank['sound'])
    bank['credits'] = [text(data/'STAR-DATA.md'), text(Path('docs/event.md')),
                       'NASA Ames Research Center / Kepler DR25 via MAST. '
                       'NASA’s Science Mission Directorate funded the Kepler mission.']
    bank['credits'].append(star['source']+' / '+star['credit']+' / '+star['mirror_credit']+' / '+star['paper'])
    bank['credits'].append(text(data/'GROUND.md'))
    reduction = scripts('transit','forest','reduction')
    bank['reducer'] = reduction+"""
onmessage=({data})=>{
  try{postMessage({solution:reduceLight(data)});}
  catch(e){postMessage({error:e.message});}
};"""
    payload = json.dumps(bank, separators=(',', ':'), allow_nan=False).replace('<', r'\u003c')
    program = '\n'.join((
        "'use strict';", 'const bank='+payload+';', scripts('app','charts','camera','lens','sky','fits'),
        reduction, scripts('kepler','hubble','clock','recovery','pulse','tess','challenge','recorder','trace','binary','contact','timing','lag','delay'), 'try{boot();}catch(e){reportError(e);}'
    ))
    if '</script' in program.lower():
        raise ValueError('Unexpected script delimiter')
    return text(code/'scope.html').replace('__HOME__',home).replace(
        '__STYLE__',text(code/'style.css')).replace('__PROGRAM__',program)


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--offline', action='store_true')
    ap.add_argument('output', type=Path)
    args = ap.parse_args()
    args.output.write_text(build(args.offline), encoding='utf-8')
