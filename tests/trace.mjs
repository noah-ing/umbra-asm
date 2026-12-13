// Compare every recorded register at every stop with instrumented Linux code.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compileFunction} from 'node:vm';
import {execFileSync} from 'node:child_process';

const read=path=>readFileSync(path,'utf8');
const script=['pulse','challenge','recorder'].map(name=>read('web/'+name+'.js')).join('\n');
const {Pulse,judgePulses,capturePulse}=compileFunction(script+
  '\nreturn {Pulse,judgePulses,capturePulse}')();
const engine=Pulse.create(readFileSync('build/pulse.wasm'));
const recorder=readFileSync('build/recorder.wasm');
const all=JSON.parse(read('data/windows.json')).flatMap(s=>judgePulses(engine,s.windows).plots);
const source=read('data/lp-310-34.csv').trim().split('\n').slice(1).map(s=>s.split(',').slice(0,2).map(Number));
all.push(...engine.scan(source).peaks,...engine.scan(Pulse.flip(source)).peaks);
const records=[],expected=[];
let steps=0;
for(const event of all){
  const {frames,result,mem}=capturePulse(recorder,event);
  assert.deepEqual(result.slice(4),[...event.gain,event.total]);
  assert.deepEqual(result.slice(0,2),event.scale);
  assert.deepEqual(frames.map(f=>f.pc),[
    ...Array.from({length:11},(_,n)=>n),
    ...event.pairs.flatMap(()=>Array.from({length:33},(_,n)=>n+11)),
    ...Array.from({length:31},(_,n)=>n+44)]);
  const row=Buffer.alloc(232);
  row.writeUInt32LE(event.pairs.length);
  Buffer.from(mem,0,200).copy(row,4);
  records.push(row);
  expected.push(Buffer.from(mem,200,28),Buffer.from(mem,232,4),Buffer.from(mem,256,64*frames.length));
  steps+=frames.length;
}
const native=execFileSync('build/trace-native',{input:Buffer.concat(records),maxBuffer:8*1024*1024});
const browser=Buffer.concat(expected);
assert.equal(native.length,browser.length);
const difference=native.compare(browser);
if(difference)throw Error('instrumented byte mismatch at '+browser.findIndex((x,i)=>x!==native[i]));
assert.equal(native.length,all.length*32+64*steps);
console.log(all.length+' pulses, '+steps+' snapshots, '+steps*15+' scalar lanes match native execution bit for bit.');
