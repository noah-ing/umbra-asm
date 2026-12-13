// Run after building forest-native, forest.wasm and transit.wasm.
// Optional --sweep reruns both rankings with training seeds 1 through 32.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {runInThisContext} from 'node:vm';

const read = path => readFileSync(path,'utf8');
const api = runInThisContext(read('web/forest.js')+'\nOutliers');
const transit = runInThisContext(read('web/transit.js')+'\nTransit');
const binary = readFileSync('build/forest.wasm');
const rank = api.create(binary);
const scan = transit.create(readFileSync('build/transit.wasm'));
const kernel = new WebAssembly.Instance(new WebAssembly.Module(binary)).exports;
const f32 = Math.fround;

// Expected path correction c(n) = 2 H(n-1) - 2(n-1)/n.
function correction(n) {
  let harmonic = 0;
  for (let i=1; i<n; i++) harmonic+=1/i;
  return 2*harmonic-2*(n-1)/n;
}

// Reconstruct each tree recursively in storage order, ignoring links for
// traversal. Validate root and right offsets and infer the population of
// every leaf from its path correction. A tree must account for its full bag.
function decode(F,slots,trees,size) {
  const I = new Int32Array(F.buffer), limit = Math.ceil(Math.log2(size));
  const table = Array.from({length:limit+1},(_,d) =>
    new Map(Array.from({length:size},(_,j) => [f32(d+correction(j+1)),j+1])));
  let next=6+trees;
  function node(depth) {
    assert.ok(next+2<=slots && depth<=limit);
    const field=I[2*next], value=F[2*next+1], right=I[2*next+2];
    next+=2;
    if (field===-1) {
      const count=table[depth].get(value);
      assert.ok(count>0);
      return {count,walk:()=>value};
    }
    assert.ok(field>=0 && field<5 && Number.isFinite(value));
    const a=node(depth+1);
    assert.equal(right,next);
    const b=node(depth+1);
    return {count:a.count+b.count,walk:x=>(x[field]<value?a:b).walk(x)};
  }
  const paths=[];
  for (let i=0;i<trees;i++) {
    assert.equal(I[12+2*i],next);
    const root=node(0);
    assert.equal(root.count,size);
    paths.push(root.walk);
  }
  assert.equal(next,slots);
  return paths;
}

function compare({F,slots},trees,size,items) {
  const paths=decode(F,slots,trees,size);
  const packet=Buffer.alloc(12+8*slots+20*items.length);
  packet.writeUInt32LE(slots,0);
  packet.writeUInt32LE(trees,4);
  packet.writeUInt32LE(items.length,8);
  packet.set(new Uint8Array(F.buffer,0,8*slots),12);
  const sums=Buffer.alloc(4*items.length);
  for (const [i,{vector}] of items.entries()) {
    vector.forEach((x,j)=>{
      assert.ok(Number.isFinite(x) && f32(x)===x);
      F[2*j]=x;
      packet.writeFloatLE(x,12+8*slots+20*i+4*j);
    });
    const expected=paths.reduce((s,walk)=>f32(s+walk(vector)),0);
    kernel.forest(trees);
    assert.equal(F[10],expected);
    sums.writeFloatLE(F[10],4*i);
  }
  const native=execFileSync('./build/forest-native',[],{input:packet});
  assert.ok(native.equals(sums),'Native and Wasm corrected path sums differ');
  return new Float32Array(sums.buffer,sums.byteOffset,items.length);
}

// A hand-built tree splits the fifth feature at 0.25. Equality goes right.
{
  const F=new Float32Array(kernel.memory.buffer), I=new Int32Array(F.buffer);
  I[12]=7;
  I[14]=4; F[15]=.25; I[16]=11;
  I[18]=-1; F[19]=1;
  I[22]=-1; F[23]=2;
  const cases=[.25-2**-26,.25,.25+2**-25].map(x=>({vector:[0,0,0,0,x]}));
  assert.deepEqual([...compare({F,slots:13},1,3,cases)],[1,2,2]);
}

// A single injected dip outside the masked primary, and two negative controls.
const toy=Array.from({length:1600},(_,i) => [
  i/100, 1+.0001*Math.sin(3*i)+.00003*Math.cos(i/7)-(Math.abs(i-516)<10?.002:0)
]);
const mask={period:3,epoch:1,duration:.1};
assert.ok(Math.abs(rank(toy,mask).peaks[0].t-5.16)<.05);
assert.equal(rank(toy.slice(0,30),mask).total,0);
assert.equal(rank(toy.map(([t])=>[t,1]),mask).total,0);

// This measures sensitivity to the random seed on a fixed record. It is
// neither a false-alarm estimate nor a probability of planet membership.
function sweep(rows,fit,reference) {
  const top=Array.from({length:32},(_,i)=>rank(rows,fit,i+1).peaks[0]);
  const within=top.filter(p=>Math.abs(p.t-reference.t)<=reference.width/2).length;
  const scores=top.map(p=>p.score);
  const range=fn=>[Math.min(...scores),Math.max(...scores)].map(fn).join('–');
  const modes=new Map();
  for (const {t} of top) modes.set(t,(modes.get(t)||0)+1);
  const leaders=[...modes].sort((a,b)=>b[1]-a[1]).slice(0,4);
  console.log('  Seeds 1–32, top center in default window',within+'/32',
              'top score range',range(x=>x.toFixed(4)),
              'most common centers (days, runs)',leaders);
}

let checked=0;
for (const name of ['hat-p-7','kepler-10']) {
  const rows=read('data/'+name+'.csv').trim().split('\n').slice(1)
    .map(line=>line.split(',').map(Number));
  const fit=scan(rows), result=rank(rows,fit);
  assert.deepEqual(rank(rows,fit,2026),result);
  const items=api.describe(rows,fit), forest=api.train(items,kernel.memory,2026);
  assert.equal(result.total,items.length);
  assert.ok(Math.abs(forest.normal-correction(128))<1e-12);
  const sums=compare(forest,result.trees,128,items);
  checked+=items.length;
  const winners=[];
  for (const [i,item] of items.entries()) {
    if (item.vector[1]>0 && item.vector[3]>0) winners.push({i,item});
  }
  winners.sort((a,b)=>sums[a.i]-sums[b.i]);
  for (const peak of result.peaks) {
    const {i,item}=winners.shift();
    assert.equal(peak.t,item.t);
    assert.equal(peak.width,item.width);
    assert.equal(peak.score,2**(-sums[i]/(result.trees*forest.normal)));
    for (let j=winners.length-1;j>=0;j--) {
      const other=winners[j].item;
      if (Math.abs(other.t-item.t)<=Math.max(other.width,item.width)) winners.splice(j,1);
    }
  }
  assert.equal(result.peaks.length,5);
  const first=result.peaks[0];
  console.log(name,items.length,'windows, top day',first.t,'score',first.score.toFixed(5));
  if (process.argv.includes('--sweep')) sweep(rows,fit,first);
}
console.log(checked,'observed windows agree across native, Wasm and JS tree traversal');
