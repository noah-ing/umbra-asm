// Preserve a compact copy of the full sector for the post-test orbital fold.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {compileFunction} from 'node:vm';
import assert from 'node:assert/strict';
const record=JSON.parse(readFileSync('data/tess-sample.json')).files.find(s=>s.tic===425064757);
const b=readFileSync(join(process.argv[2],record.product));
assert.equal(createHash('sha256').update(b).digest('hex'),record.sha256);
const Fits=compileFunction(readFileSync('web/fits.js','utf8')+'\nreturn Fits')();
const {rows,origin}=Fits.read(Uint8Array.from(b).buffer,{twoMinute:true});
assert.equal(rows.length,15295);
console.log('btjd,flux');
for(const [t,y] of rows)console.log((t+origin).toFixed(9)+','+y.toFixed(8));
