// Recompute both scores from the plotted observations and compare every
// gain with the frozen search run. No FITS downloads are needed here.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {compileFunction} from 'node:vm';

const json=file=>JSON.parse(readFileSync('data/'+file+'.json','utf8'));
const records=json('windows');
const report=json('arrow');
const files=json('tess-sample').files;
const {Pulse,judgePulses}=compileFunction(['pulse','challenge']
  .map(key=>readFileSync('web/'+key+'.js','utf8')).join('\n')+'\nreturn {Pulse,judgePulses}')();
const engine=Pulse.create(readFileSync('build/pulse.wasm'));
assert.deepEqual([records.length,files.length,report.total],[9,9,9]);
const grades={weighted:0,majority:0}, control={weighted:0,majority:0};
for(const [i,star] of records.entries()){
  const entry=report.results[i], file=files[i];
  const orient=createHash('sha256').update('UMBRA\n'+file.sha256).digest()[0]&1?-1:1;
  for(const target of [entry,star]){
    assert.deepEqual([target.tic,target.sector,target.orientation],[file.tic,file.sector,orient]);
    assert.equal(target.windows.length,5);
  }
  const result=judgePulses(engine,star.windows);
  assert.equal(result.difference,entry.difference);
  assert.equal(entry.shuffled.total,64);
  for(const key of ['weighted','majority']){
    assert.equal(result[key],entry[key]);
    grades[key]+=Number(result[key]===orient);
    control[key]+=entry.shuffled[key];
  }
  for(const [j,p] of result.plots.entries()){
    const w=entry.windows[j];
    assert.equal(p.peak,w.peak_percent);
    assert.equal(p.pairs.length,w.pairs);
    assert.deepEqual(p.gain,[w.fast_gain,w.slow_gain]);
    assert.ok(star.windows[j].btjd>0);
    assert.equal(star.windows[j].values.length,25);
  }
}
assert.deepEqual(grades,{weighted:5,majority:6});
assert.deepEqual(control,{weighted:307,majority:297});
assert.equal(report.weighted,grades.weighted);
assert.equal(report.majority,grades.majority);
console.log('All 45 pulse windows reproduce both fitted gains. Weighted 5/9, equal votes 6/9.');
