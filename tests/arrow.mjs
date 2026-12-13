// Whole-scan controls for the TESS time-direction exercise.
// No measured results or catalog epochs are provided to Pulse.scan.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runInThisContext} from 'node:vm';
const read = path=>readFileSync(path,'utf8');
const Pulse = runInThisContext(read('web/pulse.js')+'\nPulse');
const {scan}=Pulse.create(readFileSync('build/pulse.wasm'));
const data=read('data/lp-310-34.csv');
assert.equal(createHash('sha256').update(data).digest('hex'),
  JSON.parse(read('data/lp-310-34.json')).csv_sha256);
const rows=data.trim().split('\n').slice(1).map(s=>s.split(',').map(Number));
assert.equal(rows.length,16552);
const opposite=Pulse.flip(rows);
const expected=[10958,2539,16211,8361,6978];
let stable=0;
for(const a of [1,2,3,4])for(const b of [6,10,14,18]){
  const f=scan(rows,a,b), r=scan(opposite,a,b);
  assert.equal(f.total,4545);
  assert.equal(f.total,r.total);
  assert.ok(f.sum>0);
  assert.equal(f.sum,-r.sum);
  assert.deepEqual(f.peaks.map(p=>p.i),r.peaks.map(p=>rows.length-1-p.i));
  assert.deepEqual(f.peaks.slice(0,3).map(p=>p.i).sort(),expected.slice(0,3).sort());
  assert.equal(f.vote+r.vote,5);
  if(f.vote>=3)stable++;
}
assert.equal(stable,16);
const hits=scan(rows);
for(const [j,e] of hits.peaks.entries()){
  assert.equal(e.i,expected[j]);
  assert.equal(e.delta<0,j===3);
}

// Hide single pulses in white noise at the ACTUAL gapped time stamps.
// Gaussian noise in this control is synthetic. The injected profile has a
// Gaussian rise and a two-component exponential tail, unlike the fitted shape.
let state=1973;
function rand(){
  state ^= state << 13;state ^= state >>> 17;state ^= state << 5;
  return ((state>>>0)+.5)/4294967296;
}
const normal=()=>Math.sqrt(-2*Math.log(rand()))*Math.cos(2*Math.PI*rand());
const profile=t=>t<0?Math.exp(-.5*(t/2)**2):.76*Math.exp(-t/6)+.24*Math.exp(-t/23);
const trials=64;
const metrics=[0,2,4,8,16].map(height=>({height,located:0,forward:0,best:0}));
for(let n=0;n<trials;n++){
  // Use one randomly positioned 1,024-reading segment per trial
  // within the time sequence. Trials can overlap. Never fill a gap.
  const start=Math.floor(rand()*(rows.length-1024));
  const noise=rows.slice(start,start+1024).map(([t])=>[t,normal()]);
  const center=noise[64+Math.floor(rand()*896)][0];
  for(const entry of metrics){
    const sample=noise.map(([t,y])=>[t,1+.001*(y+entry.height*profile((t-center)*1440))]);
    const {peaks}=scan(sample);
    const i=peaks.findIndex(e=>Math.abs(e.t-center)*1440<4.1);
    if(i<0)continue;
    entry.located++;
    if(i===0)entry.best++;
    if(peaks[i].delta>0)entry.forward++;
  }
}
console.log('TESS: 16 shape pairs agree on direction. Synthetic pulses at 64 gapped sites per height:');
console.table(metrics);
assert.ok(metrics.at(-1).best>=48);
assert.ok(metrics[0].located<10);
