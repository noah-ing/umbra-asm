// Optional real-file test. Run from the repository root with the file from docs/fits.md.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {runInThisContext} from 'node:vm';

const Fits = runInThisContext(readFileSync('web/fits.js','utf8')+'\nFits');
const hash = data => createHash('sha256').update(data).digest('hex');
const b = readFileSync(process.argv[2]);
assert.equal(hash(b),'aa6dd2b7c1d881895d1cf223502455b39d5da218c3c2ef8abe5e14dd95540c3d');
const buffer = b.buffer.slice(b.byteOffset,b.byteOffset+b.length);
const c = Fits.read(buffer);
assert.deepEqual([c.mission,c.target,c.quarter,c.raw,c.valid,c.bin,c.rows.length],
  ['TESS','TIC 461654150',20,18954,16552,3,5545]);
assert.equal(c.median,186.47706604003906);
assert.equal(c.bjdRef,2457000);
// Independent Python reference: big-endian >d24xf4xi56x, quality zero,
// finite time and positive finite flux, arithmetic means of native triples
// with at least two good samples, median of valid unbinned fluxes.
const csv = c.rows.map(([t,f])=>t.toFixed(8)+','+f.toFixed(9)+'\n').join('');
assert.equal(hash(csv),'6068dbbeaf3879d20c81c4a60751fd0e764bb033b0c6737e52e4e9b9f0508e00');
console.log('TESS sector 20 matches the independent extract across 5,545 bins');

const n = Fits.read(buffer,{twoMinute:true});
assert.deepEqual([n.origin,n.bin,n.median,n.rows.length],[1842.5089402528833,1,c.median,c.valid]);
const rounded = readFileSync('data/lp-310-34.csv','utf8').trim().split('\n').slice(1)
  .map(line=>line.split(',').slice(0,2).map(Number));
assert.equal(rounded.length,n.rows.length);
for (const [i,[t,f]] of n.rows.entries()) {
  assert.ok(Math.abs(rounded[i][0]-t)<=5.01e-8 && Math.abs(rounded[i][1]-f)<=5.01e-8);
}
const Pulse = runInThisContext(readFileSync('web/pulse.js','utf8')+'\nPulse');
const engine = Pulse.create(readFileSync('build/pulse.wasm'));
for (const reversed of [false,true]) {
  const args = reversed ? ['--reverse'] : [];
  const raw = JSON.parse(execFileSync(process.execPath,['tools/pulse.mjs',...args,process.argv[2]]));
  const web = engine.scan(reversed ? Pulse.flip(rounded) : rounded);
  assert.deepEqual([raw.reversed,raw.candidates,raw.forward_votes,raw.peaks.length],
    [reversed,4545,reversed ? 1 : 4,5]);
  assert.deepEqual([web.total,web.vote,web.peaks.length],[raw.candidates,raw.forward_votes,5]);
  assert.ok(Math.abs(raw.delta_sum-web.sum)<0.01);
  for (const [i,p] of web.peaks.entries()) {
    const source = reversed ? n.rows.length-1-p.i : p.i;
    assert.equal(raw.peaks[i].btjd,n.origin+n.rows[source][0]);
    assert.ok(Math.abs(raw.peaks[i].delta-p.delta)<0.002);
  }
  console.log(reversed ? 'Reverse' : 'Forward', raw.forward_votes+'/5, summed gain difference',
    raw.delta_sum.toFixed(6),'from FITS,',web.sum.toFixed(6),'from CSV');
}
