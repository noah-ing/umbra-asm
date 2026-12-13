import {readFileSync} from 'node:fs';
import {compileFunction} from 'node:vm';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const read=file=>readFileSync(file,'utf8');
const csv=read('data/aa-dor.csv');
assert.equal(createHash('sha256').update(csv).digest('hex'),
  '1ad95ed89ac007768101281ad350e25c384d42bcd25c7fff3f83466c9191d0e4');
const rows=csv.trim().split('\n').slice(1).map(s=>s.split(',').map(Number));
assert.equal(rows.length,15295);
const {Transit,foldBinary}=compileFunction(read('web/transit.js')+'\n'+read('web/binary.js')+
  '\nreturn {Transit,foldBinary}')();
const scan=Transit.create(readFileSync('build/transit.wasm'));
const star=JSON.parse(read('data/windows.json')).find(r=>r.tic===425064757);
const {period,epoch,peaks,bins,other}=foldBinary(rows,star.windows,scan);
const selected=new Set(peaks.map(p=>p.cycle));
assert.equal(selected.size,5);
assert.equal(other,77);
assert.deepEqual(peaks.map(p=>p.minutes.toFixed(3)),['13.767','14.688','13.715','15.883','15.147']);
for(const w of star.windows){
  const match=rows.find(([t])=>Math.abs(t-w.btjd)<1e-8);
  assert.ok(Math.abs(match[1]-w.values[12])<5.01e-9);
}
// Delete all five cycles and repeat the primary box fit. Check the
// recovery on the other cycles with an independent bin assignment.
const keep=rows.filter(([t])=>!selected.has(Math.floor((t-epoch)/period)));
assert.equal(rows.length-keep.length,943);
const t0=keep[0][0];
const revised=scan.fit(keep.map(([t,y])=>[t-t0,y]),period).epoch+t0;
assert.ok(Math.abs(revised-epoch)<1e-7);
const pooled=new Map();
for(const [t,y] of keep){
  const orbit=(t-revised)/period;
  const offset=(orbit-Math.floor(orbit)-.5)*period*1440;
  const center=2*Math.round(offset/2);
  if(!pooled.has(center))pooled.set(center,[]);
  pooled.get(center).push(100*(y-1));
}
for(const [t,y,n] of bins){
  const values=pooled.get(t).sort((a,b)=>a-b);
  assert.equal(values.length,n);
  assert.ok(n>=70);
  const median=(values[(n-1)>>1]+values[n>>1])/2;
  assert.ok(Math.abs(median-y)<1e-8);
}
assert.equal(bins.find(b=>b[0]===0)[1].toFixed(2),'-2.53');
assert.equal(bins.find(b=>b[0]===14)[1].toFixed(2),'5.39');
console.log('AA Dor: removed five cycles and 943 measurements. The same recovery remains over 77 other orbits.');
