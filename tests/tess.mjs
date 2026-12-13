// Optional real-file test. Run from the repository root with the file from docs/fits.md.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {runInThisContext} from 'node:vm';

const Fits = runInThisContext(readFileSync('web/fits.js','utf8')+'\nFits');
const hash = data => createHash('sha256').update(data).digest('hex');
const b = readFileSync(process.argv[2]);
assert.equal(hash(b),'aa6dd2b7c1d881895d1cf223502455b39d5da218c3c2ef8abe5e14dd95540c3d');
const c = Fits.read(b.buffer.slice(b.byteOffset,b.byteOffset+b.length));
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
