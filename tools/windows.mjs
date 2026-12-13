// Rebuild the browser's 45 short windows after obtaining the nine TESS files.
// Run from the repository root with node tools/windows.mjs build/nine.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {compileFunction} from 'node:vm';
const dir=process.argv[2];
if(!dir)throw Error('Pass the directory of pinned TESS files.');
const json=f=>JSON.parse(readFileSync('data/'+f+'.json','utf8'));
const {Fits,Pulse}=compileFunction(readFileSync('web/fits.js','utf8')+'\n'+
  readFileSync('web/pulse.js','utf8')+'\nreturn {Fits,Pulse}')();
const engine=Pulse.create(readFileSync('build/pulse.wasm'));
const files=json('tess-sample').files;
const out=json('arrow').results.map((entry,n)=>{
  const product=files[n],bytes=readFileSync(join(dir,product.product));
  assert.equal(product.tic,entry.tic);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),product.sha256);
  const record=Fits.read(Uint8Array.from(bytes).buffer,{twoMinute:true});
  const input=entry.orientation===1?record.rows:Pulse.flip(record.rows);
  const result=engine.scan(input);
  assert.equal(result.total,entry.eligible);
  assert.equal(result.sum,entry.difference);
  const windows=result.peaks.map((e,i)=>{
    const original=entry.windows[i];
    assert.equal(e.i,original.index);
    assert.equal(e.t,original.day);
    assert.deepEqual(e.gain,[original.fast_gain,original.slow_gain]);
    const row=entry.orientation===1?record.rows[e.i]:record.rows.at(-1-e.i);
    return {btjd:record.origin+row[0],values:e.slots.map(r=>r?r[1]:null)};
  });
  return {tic:entry.tic,sector:entry.sector,orientation:entry.orientation,windows};
});
console.log(JSON.stringify(out));
