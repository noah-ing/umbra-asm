import {readFileSync} from 'node:fs';
import {runInThisContext} from 'node:vm';
import assert from 'node:assert/strict';
const source=p=>readFileSync(p,'utf8');
const lib=name=>runInThisContext(source('web/'+name.toLowerCase()+'.js')+'\n'+name);
const Clock=lib('Clock'), Outliers=runInThisContext(source('web/forest.js')+'\nOutliers');
const scan=lib('Transit').create(readFileSync('build/transit.wasm'));
const rank=Outliers.create(readFileSync('build/forest.wasm'));
function load(name){
  const origin=JSON.parse(source('data/'+name+'.json')).time_origin_bkjd;
  const rows=source('data/'+name+'.csv').trim().split('\n').slice(1).map(s=>s.split(',').map(Number));
  return {origin,rows};
}
function learn(data){
  const fit=scan(data.rows);
  return {origin:data.origin,...rank(data.rows,fit)};
}
const first=load('kepler-10'),later=load('kepler-10-q6');
const model=Clock.infer(learn(first),learn(later));
assert.equal(model.cycles,10);assert.ok(Math.abs(model.miss)<model.width/2);
console.log('Fixed ephemeris',model);
for(const d of [1,2,3,4]){
  const events=[first,later].flatMap(r=>Clock.predict(model,r,d));
  console.log('Division',d,events.map(w=>[w.time.toFixed(4),w.depth==null?'gap':Math.round(w.depth*1e6)]));
}
if(process.argv[2]){
  const test=load(process.argv[2]);
  console.log('Held-out windows',Clock.check(model,test));
}
