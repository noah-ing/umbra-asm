// From the repository root after building transit-native and transit.wasm.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {runInThisContext} from 'node:vm';

const read = file => readFileSync(file,'utf8');
const directory = process.argv[2] || 'data';
const csv = name => read(directory+'/'+name+'.csv').trim().split('\n')
  .slice(1).map(line => line.split(',').map(Number));
const Transit = runInThisContext(read('web/transit.js')+'\nTransit');
const binary = readFileSync('build/transit.wasm');
const scan = Transit.create(binary);
const f32 = Math.fround;

// Independent reference. Evaluate each proposed box from individual points,
// re-estimating the group means in double precision without prefix sums.
function brute(rows,freq) {
  const n = rows.length, bins = 128;
  const index = rows.map(([t]) => Math.floor(f32(f32(t-rows[0][0])*freq)*bins)%bins);
  const mean = rows.reduce((s,r) => s + r[1],0)/n;
  const variance = rows.reduce((s,r) => s + (r[1]-mean)**2,0)/n;
  let best = 0;
  for (let i=0; i<bins; i++) {
    for (let width=1; width<=18; width++) {
      let m=0, sumIn=0, sumOut=0;
      for (let j=0; j<n; j++) {
        if ((index[j]-i+bins)%bins < width) {sumIn+=rows[j][1]; m++;}
        else sumOut+=rows[j][1];
      }
      if (m<6 || m*2>=n) continue;
      const delta = sumOut/(n-m) - sumIn/m;
      if (delta>0) best = Math.max(best,delta**2*m*(n-m)/(n*n*variance));
    }
  }
  return best;
}

// Compare every coarse trial and a selection of finer trials bit for bit.
// Give native and Wasm identical f32 input and compare all five outputs.
function crossCheck(rows,result) {
  const n=rows.length, {periods,powers,period}=result;
  const cases = Array.from(periods,p => [128,f32(1/p)]);
  for (const bins of [512,2048]) {
    for (const p of [period,period/2,period*2]) cases.push([bins,f32(1/p)]);
  }
  const packet = Buffer.alloc(4+8*n+16*(cases.length+1));
  packet.writeUInt32LE(n,0);
  const mean = rows.reduce((s,r) => s+r[1],0)/n;
  const sd = Math.sqrt(rows.reduce((s,r) => s+(r[1]-mean)**2,0)/n);
  for (const [i,[t,y]] of rows.entries()) {
    packet.writeFloatLE(t-rows[0][0],4+8*i);
    packet.writeFloatLE((y-mean)/sd,8+8*i);
  }
  const k = new WebAssembly.Instance(new WebAssembly.Module(binary)).exports;
  k.memory.grow(Math.ceil(n*8/65536));
  Buffer.from(k.memory.buffer).set(packet.subarray(4,4+8*n),32832);
  const wasm = Buffer.alloc(20*cases.length);
  for (const [i,[bins,freq]] of cases.entries()) {
    const pos=4+n*8+i*16;
    packet.writeUInt32LE(bins,pos);
    packet.writeUInt32LE(bins/128,pos+4);
    packet.writeUInt32LE(18*bins/128,pos+8);
    packet.writeFloatLE(freq,pos+12);
    k.transit(n,bins,bins/128,18*bins/128,freq);
    wasm.set(new Uint8Array(k.memory.buffer,0,20),20*i);
    if (i<periods.length) assert.ok(Math.abs(wasm.readFloatLE(20*i)-powers[i]) < 1e-5);
  }
  const native=execFileSync('./build/transit-native',[],{input:packet});
  assert.ok(native.equals(wasm),'Native and Wasm fits must match exactly');
  const peak=powers.indexOf(Math.max(...powers));
  for (const i of [0,peak,periods.length-1]) {
    assert.ok(Math.abs(brute(rows,cases[i][1])-powers[i]) < 1e-5);
  }
  return cases.length;
}

// Uneven cadence, nonzero clock origin, transit wrapping across phase zero.
const artificial=[];
for(let i=0; i<1300; i++){
  const t = i*.012 + .001*Math.sin(i);
  const phase = (t+.01)/1.732;
  const y = 1 + .0003*Math.sin(11*i) - (Math.abs(phase-Math.round(phase))<.035 ? .004:0);
  artificial.push([2454833+t,y]);
}
const injected = scan(artificial);
assert.ok(Math.abs(injected.period-1.732)<.002);
assert.ok(Math.abs(injected.depth-.004)<.0002);
// The known box explains about 96% of this noisy signal.
assert.ok(injected.power>.94);
assert.ok(scan.fit(artificial,1.732).power>.94);
let compared=crossCheck(artificial,injected);

// Published periods are used only here, after the blind scan.
for (const [name,expected] of [['hat-p-7',2.2047354],['kepler-10',.8374907]]) {
  const rows = csv(name);
  const real = scan(rows);
  assert.ok(Math.abs(real.period-expected)<.001);
  assert.ok(real.events>=4 && real.power>.2);
  assert.ok(real.alternatives.some(a => Math.abs(a.period/real.period-2)<.01));
  assert.ok(Math.abs(scan.fit(rows,real.period).power-real.power)<1e-6);
  compared+=crossCheck(rows,real);

  const shuffled=Transit.shuffle(rows);
  assert.deepEqual(shuffled.map(r=>r[0]),rows.map(r=>r[0]));
  assert.deepEqual(shuffled.map(r=>r[1]).sort(),rows.map(r=>r[1]).sort());
  const control=scan(shuffled);
  assert.ok(control.power<.06 && control.power<real.power/4);
  const test=scan.holdout(rows);
  assert.ok(test.windows>=2 && test.dimmer===test.windows && test.depth>0);
  // A changed test partition cannot change the training prediction.
  const changed=rows.map(([t,y],i)=>[t,i<test.split ? y : 2-y]);
  const reverse=scan.holdout(changed);
  assert.equal(reverse.train.period,test.train.period);
  assert.ok(Math.abs(reverse.depth+test.depth)<1e-10);
  console.log(name,real.period.toFixed(6)+' d',Math.round(real.depth*1e6)+' ppm',
              real.boxes+' boxes',test.dimmer+'/'+test.windows+' held-out dips');
}
assert.throws(()=>scan([]),RangeError);
assert.throws(()=>scan(artificial.map(([t])=>[t,1])),RangeError);
assert.throws(()=>scan(artificial.slice().reverse()),RangeError);
assert.throws(()=>scan.fit(artificial,NaN),RangeError);
console.log(compared,'raw trial fits match native and Wasm byte for byte');
