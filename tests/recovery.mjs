// Reproduce the archived thresholds, then validate window counts and
// depths independently, with linear filtering instead of binary search.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {runInThisContext} from 'node:vm';
const read=p=>readFileSync(p,'utf8');
const api=runInThisContext(['transit','forest','reduction','clock'].map(k=>read('web/'+k+'.js')).join('\n')+
  '\n({Clock,reduceLight})');
const {Clock,reduceLight}=api;
function record(name){
  const data=read('data/'+name+'.csv'),meta=JSON.parse(read('data/'+name+'.json'));
  assert.equal(createHash('sha256').update(data).digest('hex'),meta.csv_sha256);
  const rows=data.trim().split('\n').slice(1).map(line=>line.split(',').map(Number));
  assert.equal(rows.length,meta.samples);
  return {origin:meta.time_origin_bkjd,rows};
}
const first=record('kepler-10'),later=record('kepler-10-q6');
const [a,b]=reduceLight({pair:[first.rows,later.rows],
  transit:readFileSync('build/transit.wasm'),forest:readFileSync('build/forest.wasm')});
const model=Clock.infer({...a,origin:first.origin},{...b,origin:later.origin});
assert.equal(model.cycles,10);
assert.ok(Math.abs(model.period-45.28913603336)<1e-10);
assert.deepEqual([first,later].flatMap(r=>Clock.predict(model,r,2))
  .filter(w=>w.cycle%2).map(w=>Math.round(w.depth*1e6)),[6,-35,-2]);

const withheld=record('kepler-10-q2'),results=Clock.check(model,withheld);
assert.equal(results.length,2);
const days=withheld.rows.map(([t,y])=>[t+withheld.origin,y]);
function estimate(center){
  let left=[],inner=[],right=[];
  for(const [x,y] of days){
    const dt=(x-center)*24;
    if(Math.abs(dt)<=2.5)inner.push(y);
    else if(Math.abs(dt)<=7.5)(dt<0?left:right).push(y);
  }
  const avg=a=>a.reduce((s,y)=>s+y,0)/a.length;
  return left.length>=3&&right.length>=3&&inner.length>=5?
    (avg(left)+avg(right))*.5-avg(inner):null;
}
const pool=days.map(([x])=>estimate(x)).filter(d=>d!==null);
assert.equal(pool.length,3260);
for(const [i,w] of results.entries()){
  const truth=estimate(w.time);
  assert.ok(Math.abs(truth-w.depth)<1e-12);
  assert.equal(w.atLeastAsDeep,pool.filter(d=>d>=truth).length);
  assert.equal(w.atLeastAsDeep,[5,1][i]);
  assert.equal(Math.round(w.depth*1e6),[338,374][i]);
  assert.deepEqual(w.count,[[5,7,8],[10,10,11]][i]);
}
const gap=withheld.rows.filter(([t])=>Math.abs(t-results[0].t)>.2);
assert.equal(Clock.check(model,{origin:withheld.origin,rows:gap})[0].depth,null);
console.log('Kepler-10 c, two frozen windows, independent ranks and missing-data control verified');
