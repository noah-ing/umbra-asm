// Stream identical single-precision records through the native and Wasm
// kernels. Independently fit two regressions in double precision.
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {runInThisContext} from 'node:vm';

const native='./build/pulse-native';
const binary=readFileSync('build/pulse.wasm');
const {instance}=await WebAssembly.instantiate(binary);
const kernel=instance.exports, arena=Buffer.from(kernel.memory.buffer,0,228);
const f32=Math.fround, sum=a=>a.reduce((s,x)=>s+x,0);
const pair=(k,l,r)=>[l,r,Math.exp(-k),Math.exp(-.2*k)].map(f32);

// Center the data first. Calculate the fitted residual sum of squares
// directly, avoiding the kernel's raw moments and covariance shortcut.
function reference(peak,pairs) {
  const y=[peak], x=[1], reversed=[1];
  for(const [l,r,a,b] of pairs){y.push(l,r);x.push(a,b);reversed.push(b,a);}
  const my=sum(y)/y.length, mx=sum(x)/x.length;
  const total=sum(y.map(v=>(v-my)**2));
  function fit(template) {
    const cov=sum(template.map((v,i)=>(v-mx)*(y[i]-my)));
    const variance=sum(template.map(v=>(v-mx)**2));
    const amp=Math.max(0,cov/variance);
    const residual=sum(template.map((v,i)=>(y[i]-my-amp*(v-mx))**2));
    return [amp,total-residual];
  }
  const [a,d]=fit(x), [b,e]=fit(reversed);
  const energy=sum(y.map(v=>v*v)), norm=Math.sqrt(energy);
  // A relative tolerance on an individual reduction is ill-conditioned
  // near zero. Use the original data norm or squared norm for each unit.
  return {values:[a,b,my,mx,d,e,total],
          scales:[norm,norm,norm/Math.sqrt(y.length),1,energy,energy,energy]};
}

const input=[], expected=[];
function append(peak,pairs) {
  assert.ok(pairs.length>=8 && pairs.length<=12);
  const packet=Buffer.alloc(232);
  packet.writeUInt32LE(pairs.length);
  const data=[f32(peak),1,...pairs.flat()];
  data.forEach((v,j)=>packet.writeFloatLE(v,4+4*j));
  input.push(packet);
  expected.push(reference(data[0],pairs));
}
function both(peak,pairs) {
  const index=input.length;
  append(peak,pairs);
  append(peak,pairs.map(([l,r,a,b])=>[r,l,a,b]));
  return index;
}

// Box–Muller Gaussian noise, positive bursts, downward excursions and
// noiseless injected signals. Removing paired offsets preserves symmetry.
let state=713;
function uniform() {
  state^=state<<13;state^=state>>>17;state^=state<<5;
  return ((state>>>0)+.5)/4294967296;
}
const gaussian=()=>Math.sqrt(-2*Math.log(uniform()))*Math.cos(2*Math.PI*uniform());
for(let i=0;i<1024;i++){
  const offsets=Array.from({length:12},(_,j)=>j+1);
  while(offsets.length>8+i%5)offsets.splice(2+Math.floor(uniform()*(offsets.length-2)),1);
  const amp=[0,1,-1,1][i%4]*(5+100*uniform());
  const y=x=>amp*x+(i%4===3?0:gaussian());
  both(y(1),offsets.map(k=>pair(k,y(Math.exp(-k)),y(Math.exp(-.2*k)))));
}

// Independent extraction from the original two-minute TESS series.
// A missing or mistimed sample discards its partner on the opposite side.
const photometry=readFileSync('data/lp-310-34.csv','utf8').trim().split('\n').slice(1)
  .map(line=>line.split(',').slice(0,2).map(Number));
const rows=photometry.map(([t,flux])=>[t,(flux-1)*100]);
const real=[];
for(const [i,[t,peak]] of rows.entries()){
  if(!(peak>0))continue;
  function side(sign) {
    const bins=[];
    for(let j=i+sign;j>=0&&j<rows.length;j+=sign){
      const minutes=sign*(rows[j][0]-t)*1440;
      if(minutes>24.2)break;
      const k=Math.round(minutes/2);
      if(k>0 && k<=12 && Math.abs(minutes-2*k)<=.2)bins[k]=rows[j][1];
    }
    return bins;
  }
  const left=side(-1),right=side(1);
  if(!(peak>left[1] && peak>right[1]) || left[2]==null || right[2]==null)continue;
  const pairs=[];
  for(let k=1;k<=12;k++){
    if(left[k]!=null && right[k]!=null)pairs.push(pair(k,left[k],right[k]));
  }
  if(pairs.length>=8)real.push({i,t,index:both(peak,pairs)});
}
assert.equal(real.length,4545);
const bytes=execFileSync(native,[],{input:Buffer.concat(input)});
assert.equal(bytes.length,input.length*28);
const output=Buffer.alloc(bytes.length),results=[];
let worst=0;
for(const [i,packet] of input.entries()){
  packet.copy(arena,0,4);
  kernel.pulse(packet.readUInt32LE(0));
  arena.copy(output,i*28,200,228);
  const {values,scales}=expected[i];
  const result=values.map((v,k)=>{
    const value=arena.readFloatLE(200+4*k);
    const error=Math.abs(value-v)/scales[k];
    assert.ok(error<2e-6,'record '+i+' output '+k+' scaled error '+error);
    worst=Math.max(worst,error);
    return value;
  });
  results.push(result);
  if(i%2){
    const original=results[i-1];
    assert.deepEqual(result,[1,0,2,3,5,4,6].map(k=>original[k]));
  }
}
assert.ok(output.equals(bytes),'Native and Wasm must agree byte for byte');
const oversized=Buffer.alloc(232);
oversized.writeUInt32LE(13);
for(const bad of [Buffer.alloc(232),input[0].subarray(0,231),oversized]){
  const p=spawnSync(native,[],{input:bad});
  assert.equal(p.status,1);
  assert.equal(p.stdout.length,0);
}
// Select on the larger reduction in either direction, using only the
// independent double-precision fits. Check the browser's full pipeline on
// both orientations, including extraction, separation and vote counting.
const peaks=[];
for(const p of real){
  const [a,b]=expected[p.index].values.slice(4,6);
  p.score=Math.max(a,b);
  p.delta=a-b;
}
for(const p of real.sort((a,b)=>b.score-a.score)){
  if(p.score>0 && peaks.every(q=>Math.abs(p.t-q.t)>48/1440))peaks.push(p);
  if(peaks.length===5)break;
}
const Pulse=runInThisContext(readFileSync('web/pulse.js','utf8')+'\nPulse');
const {scan}=Pulse.create(binary);
const forward=scan(photometry),backward=scan(Pulse.flip(photometry));
assert.equal(forward.total,real.length);
assert.equal(backward.total,real.length);
assert.deepEqual(forward.peaks.map(p=>p.i),peaks.map(p=>p.i));
assert.deepEqual(backward.peaks.map(p=>rows.length-1-p.i),peaks.map(p=>p.i));
assert.equal(forward.vote,peaks.filter(p=>p.delta>0).length);
assert.equal(forward.vote,4);
assert.equal(backward.vote,1);
assert.equal(backward.sum,-forward.sum);
for(const [i,p] of peaks.entries()){
  const [f,r]=results[p.index].slice(4,6);
  assert.deepEqual(forward.peaks[i].gain,[f,r]);
  assert.deepEqual(backward.peaks[i].gain,[r,f]);
}
console.log(real.length,'TESS maxima. Forward votes',forward.vote+'/5, reversed',backward.vote+'/5.');
console.log(input.length,'pulse fits matched native and Wasm, including exact reversals.',
            'Largest scaled error',worst.toPrecision(4));
