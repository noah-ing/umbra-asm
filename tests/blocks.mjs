// Exercise the browser's measurements, arena layout and percentile intervals.
// The reference below consumes the original columns, never the packed arena.
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {compileFunction} from 'node:vm';

const read=path=>readFileSync(path,'utf8');
const Contacts=compileFunction(read('web/contact.js')+'\nreturn Contacts')();
const Lag=compileFunction(read('web/lag.js')+'\nreturn Lag')();
const wasm=readFileSync('build/blocks.wasm');
const run=Lag.kernel(wasm),native='./build/blocks-native';
const raw=new WebAssembly.Instance(new WebAssembly.Module(wasm)).exports;
const page=Buffer.from(raw.memory.buffer);
function close(actual,expected,tol=1e-6){
  assert.ok(Math.abs(actual-expected)<tol,`${actual} differs from ${expected}`);
}

// Concatenate circular blocks, cutting each segment to its original size.
// Round the data and each intermediate sum as in a scalar SSE reduction.
function reference(columns,block,reps=8000,state=425064757){
  const data=columns.map(col=>col.map(Math.fround));
  const total=data[0].length+data[1].length;
  function draw(n){
    do{
      state^=state<<13;
      state^=state>>>17;
      state^=state<<5;
    }while((state>>>25)>=n);
    return state>>>25;
  }
  return Array.from({length:reps},()=>{
    let sum=0;
    for(const col of data){
      let start;
      for(let i=0;i<col.length;i++){
        if(i%block===0)start=draw(col.length);
        const index=(start+i%block)%col.length;
        sum=Math.fround(sum+col[index]);
      }
    }
    return Math.fround(sum/total);
  });
}

// Replay the browser input on Linux and on a Wasm page filled with a marker.
// Check every result bit, the reserved zero words and the exact write extent.
let trials=0;
function check(columns,block,reps,seed){
  let record;
  const actual=run(columns,block,reps,seed,bytes=>{record=Buffer.from(bytes);});
  assert.equal(record.length,1056);
  const expected=reference(columns,block,reps,seed);
  assert.equal(actual.length,expected.length);
  expected.forEach((x,i)=>assert.equal(actual[i],x,`block ${block}, trial ${i}`));
  const output=Buffer.alloc(8*expected.length);
  expected.forEach((x,i)=>output.writeFloatLE(x,8*i));
  assert.ok(execFileSync(native,[],{input:record}).equals(output),'native output differs');
  page.fill(0xa5);
  record.copy(page);
  const after=Buffer.from(page);
  output.copy(after,1056);
  raw.blocks(expected.length);
  assert.ok(page.equals(after),'Wasm arena differs');
  trials+=actual.length;
  return {means:actual,record};
}

const rows=read('data/aa-dor.csv').trim().split(/\r?\n/).slice(1).map(s=>s.split(',').map(Number));
const cross=Contacts.crossing(readFileSync('build/contact.wasm'));
const triples=Lag.triplets(Contacts.measure(rows,cross));
assert.equal(triples.length,78);
for(const [i,{n,start,middle,end,halfway,lag}] of triples.entries()){
  const cycle=i<35?i+2:i+13;
  assert.deepEqual([n,start.n,middle.n,end.n],[cycle,cycle,cycle,cycle+1]);
  assert.ok(start.t<middle.t&&middle.t<end.t);
  assert.equal(halfway,(start.t+end.t)/2);
  close(lag,43200*((middle.t-start.t)-(end.t-middle.t)),5e-8);
}
const strata=Lag.strata(triples),lags=triples.map(t=>t.lag);
assert.deepEqual(strata,[lags.slice(0,35),lags.slice(35)]);
close(Lag.mean(strata[0]),3.153752);
close(Lag.mean(strata[1]),6.404377);
close(Lag.mean(lags),4.945763);
for(const [block,lo,hi] of [[1,2.139383,7.694891],[4,2.818459,7.113134],[8,3.094184,6.891631]]){
  const {means}=check(strata,block);
  assert.equal(means.length,8000);
  const limits=Lag.interval(means);
  close(limits[0],lo);
  close(limits[1],hi);
}

// Unequal lengths, signed values, repeated rejections, wrap, partial blocks,
// the maximum column length and seeds with their high bit set.
check([[1],[7,7,7]],128,1,1);
check([[-3,.3,2],[12,1,2,-.4,5]],2,97,0xffffffff);
const full=Array.from({length:128},(_,i)=>(i-64)/7);
check([full,full.slice(0,127)],128,31,0x80000000);
const {record}=check([[1],[2]],1,9,1);
for(const cols of [[],[[],[1]],[full.concat(1),[1]],[[NaN],[1]]])
  assert.throws(()=>run(cols,1),RangeError);
for(const args of [[0],[129],[1,0],[1,8001],[1,5,0]])
  assert.throws(()=>run(strata,...args),RangeError);

// Bypass the wrapper to verify rejection by both assembly builds.
for(const [offset,bad] of [[0,0],[4,129],[8,0],[12,0],[12,129],[16,0x7fc00000],[20,0],[20,8001]]){
  const input=Buffer.from(record);
  input.writeUInt32LE(bad,offset);
  const p=spawnSync(native,[],{input,timeout:2000});
  assert.equal(p.status,1);
  assert.equal(p.stdout.length,0);
  page.fill(0xa5);
  input.copy(page);
  const before=Buffer.from(page);
  raw.blocks(input.readUInt32LE(20));
  assert.ok(page.equals(before),'rejected call modified memory');
}
const short=spawnSync(native,[],{input:record.subarray(0,1055)});
assert.equal(short.status,1);
assert.equal(short.stdout.length,0);
console.log(`78 AA Dor triplets, 35 + 43 across the gap. ${trials} trial means match native, Wasm and JS.`);
