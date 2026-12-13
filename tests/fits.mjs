// Run at the repository root. Optionally pass the directory with all five original FITS files.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {runInThisContext} from 'node:vm';

const Fits = runInThisContext(readFileSync('web/fits.js','utf8') + '\nFits');
const near = (x,y,eps=1e-9) => assert.ok(Math.abs(x-y) <= eps, x + ' differs from ' + y);

// Deliberately reorder the columns, vary scalar notation and put bit fields
// between the measured values. No row offsets are shared with Kepler DR25.
function tess(points, patch={}) {
  const pad = n => Math.ceil(n/2880)*2880;
  const cards = obj => {
    const lines = Object.entries(obj).map(([k,v]) =>
      (k.padEnd(8)+'= '+v).padEnd(80));
    const text = lines.join('')+'END'.padEnd(80);
    return Buffer.from(text.padEnd(pad(text.length)), 'ascii');
  };
  const primary = cards({SIMPLE:'T',BITPIX:8,NAXIS:0,EXTEND:'T',TELESCOP:"'TESS    '",
    OBJECT:"'TIC 543210'", TICID:543210, SECTOR:2, ORIGIN:"'O''Brien / Lab' / test"});
  const table = cards({XTENSION:"'BINTABLE'",BITPIX:8,NAXIS:2,NAXIS1:21,NAXIS2:points.length,
    PCOUNT:0,GCOUNT:1,TFIELDS:5,EXTNAME:"'LIGHTCURVE'",TIMESYS:"'TDB'",TIMEUNIT:"'d'",
    BJDREFI:2457000,BJDREFF:'0.0D+00',TIMEDEL:1/48,
    TTYPE1:"'QUALITY'",TFORM1:"'J'",TTYPE2:"'OTHER'",TFORM2:"'9X'",
    TTYPE3:"'PDCSAP_FLUX'",TFORM3:"'1E'",TUNIT3:"'e-/s'",
    TTYPE4:"'AUX'",TFORM4:"'3A'",TTYPE5:"'TIME'",TFORM5:"'D'",
    TUNIT5:"'BJD - 2457000, days'", ...patch});
  const body = Buffer.alloc(pad(21*points.length));
  for (const [i,[t,f,q=0]] of points.entries()) {
    body.writeInt32BE(q,21*i);
    body.writeFloatBE(f,21*i+6);
    body.writeDoubleBE(t,21*i+13);
  }
  return Uint8Array.from(Buffer.concat([primary,table,body])).buffer;
}

const sample = [[0,4,16],[1,10],[2,NaN],[3,0],[4,-1],[5,Infinity],
  [NaN,1],[Infinity,2],[6,13,2],[7,20],[8,40],[9,80]];
const x = Fits.read(tess(sample));
assert.deepEqual([x.target,x.mission,x.quarter,x.origin,x.bjdRef,x.raw,x.valid,x.bin,x.median],
  ['TIC 543210','TESS',2,1,2457000,12,4,1,30]);
assert.deepEqual(x.rows,[[0,1/3],[6,2/3],[7,4/3],[8,8/3]]);

const series = (n,dt) => Array.from({length:n},(_,i)=>[1530+i*dt,100 + i%3]);
const fast = series(1500,1/4320);  // 20-second cadence
fast[0][2]=1;
for (let i=15;i<23;i++) fast[i][2]=1;   // second bin lacks a majority
for (let i=39;i<fast.length;i++) fast[i][0]+=2;   // third straddles a gap
const y=Fits.read(tess(fast,{TIMEDEL:1/4320}));
assert.equal(y.rows.length,98);
assert.equal(y.bin,15);
assert.equal(y.median,101);
near(y.firstGood,1530+1/4320);
near(y.origin,1530+7.5/4320);
near(y.rows[1][0],2+(52-7.5)/4320);
const capped=Fits.read(tess(series(16384,1/48)));
assert.equal(capped.rows.length,8192);
assert.equal(capped.bin,2);

// Only the pulse experiment retains every good two-minute sample.
const native = (points,patch={}) => Fits.read(tess(points,
  {PROCVER:"'spoc-4.0'",TIMEDEL:1/720,...patch}),{twoMinute:true});
const two = series(32768,1/720);
two[0][2]=1;
two[9][2]=2;
two[13][1]=0;
two[17][1]=NaN;
const kept = native(two);
assert.deepEqual([kept.raw,kept.valid,kept.rows.length,kept.bin],[32768,32764,32764,1]);
near(kept.origin,two[1][0]);
near(kept.rows[8][0],9/720); // preserve the gap at row 9
assert.throws(()=>native([...two,[2000,99]]),/32,768/);
assert.throws(()=>native(two.slice(0,35)),/32 good/);
assert.equal(native(two.slice(0,36)).valid,32);
assert.throws(()=>native(two,{PROCVER:"'Other'"}),/SPOC/);
assert.throws(()=>native(two,{TTYPE1:"'SAP_QUALITY'"}),/SPOC/);
assert.throws(()=>native(fast,{TIMEDEL:1/4320}),/two-minute/);
assert.throws(()=>native(series(32,1/1440)),/overlap/);
assert.throws(()=>native(series(32,1/48)),/adjacent/);
const spike = series(32,1/720);
spike[0][1]=101000;
assert.equal(native(spike).rows[0][1],1000);
spike[0][1]++;
assert.throws(()=>native(spike),/median/);

for (const [patch,message] of [
  [{EXTNAME:"'PIXELS'"},/LIGHTCURVE/], [{NAXIS1:19},/widths/],
  [{TFORM2:"'1PJ(3)'"},/fixed-width/], [{TFORM5:"'2E'"},/scalar/],
  [{TTYPE2:"'TIME'"},/scalar/], [{TTYPE3:"'SAP_FLUX'"},/PDCSAP_FLUX/],
  [{NAXIS2:8000},/incomplete/], [{NAXIS2:1e9},/NAXIS2/],
  [{TTYPE1:"'FLAG'"},/quality/], [{TSCAL3:2},/Scaled/],
  [{TIMEUNIT:"'s'"},/times/], [{BJDREFI:2454833},/times/],
  [{TIMEDEL:-1},/cadence/], [{TIMEZERO:1},/times/]
]) assert.throws(()=>Fits.read(tess(sample,patch)),message);
assert.throws(()=>Fits.read(tess([[0,5],[0,7]])),/increasing/);
assert.throws(()=>Fits.read(tess([[1,0],[2,10,1]])),/No usable/);
assert.throws(()=>Fits.read(tess(sample).slice(0,-1)),/Truncated/);
assert.throws(()=>Fits.read(Uint8Array.of(31,139).buffer),/Unzip/);
assert.throws(()=>Fits.read(new ArrayBuffer(600)),/uncompressed/);
assert.equal(Fits.maxBytes,128*1024*1024);
console.log('Synthetic TESS photometry, flags, binning, gaps, units and invalid input passed');

if (process.argv[2]) {
  const folder = process.argv[2], data = process.argv[3] || 'data';
  const load = file => readFileSync(join(data,file),'utf8');
  const fromFits = (name,sha) => {
    const bytes = readFileSync(join(folder,name));
    assert.equal(createHash('sha256').update(bytes).digest('hex'),sha);
    const buffer = bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length);
    assert.throws(()=>Fits.read(buffer,{twoMinute:true}),/TESS SPOC/);
    return Fits.read(buffer);
  };
  for (const key of ['hat-p-7','kepler-10']) {
    const ref = JSON.parse(load(key+'.json'));
    const c = fromFits(ref.product,ref.fits_sha256);
    assert.deepEqual([c.mission,c.target,c.quarter,c.raw,c.valid,c.bin,c.rows.length],
      ['Kepler','KIC '+ref.kic,ref.quarter,ref.raw_samples,ref.quality_zero_valid_samples,ref.bin_cadences,ref.samples]);
    near(c.origin,ref.time_origin_bkjd);
    near(c.median,ref.median_pdcsap_electrons_per_second);
    const csv = load(key+'.csv').trim().split('\n').slice(1);
    assert.equal(csv.length,c.rows.length);
    for (const [i,[t,f]] of c.rows.entries()) {
      const [rt,rf]=csv[i].split(',').map(Number);
      near(t,rt,5.01e-9);
      near(f,rf,5.01e-10);
    }
  }
  const replay = JSON.parse(load('kepler-90i.json'));
  for (const q of replay.quarters) {
    const c=fromFits(q.product,q.fits_sha256);
    assert.deepEqual([c.target,c.quarter,c.raw,c.valid,c.rows.length],
      ['KIC '+replay.kic,q.quarter,q.raw_samples,q.valid_samples,q.valid_samples]);
    for (const w of replay.windows.filter(w=>w.quarter===q.quarter)) {
      const points = c.rows.map(([t,f]) => [(t+c.origin-w.center_bkjd)*24,
        (f*c.median/w.baseline_electrons_per_second-1)*1e6]).filter(([h])=>Math.abs(h)<=12);
      assert.equal(points.length,w.points.length);
      for (const [i,[h,ppm]] of points.entries()) {
        near(h,w.points[i][0],5.1e-7);
        near(ppm,w.points[i][1],5.1e-4);
      }
    }
  }
  console.log('Five original Kepler products agree with the independently extracted samples');
}
