// Run the browser measurement code unchanged. Each arena is replayed by
// the native kernel, with its previous results removed before submission.
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {compileFunction} from 'node:vm';

const read=path=>readFileSync(path,'utf8');
const csv=path=>read(path).trim().split(/\r?\n/).slice(1).map(line=>line.split(','));
const C=compileFunction(read('web/contact.js')+'\nreturn Contacts')();
const {clocks,offset,median}=C;
const day=86400;
function close(value,target,limit){
  assert.ok(Math.abs(value-target)<limit,`${value} differs from ${target} by >= ${limit}`);
}

const records=[],outputs=[];
function capture(n,block){
  const src=Buffer.from(block.buffer,block.byteOffset,block.byteLength);
  const record=Buffer.alloc(292);
  assert.equal(src.length,288);
  record.writeUInt32LE(n);
  src.copy(record,4);
  record.fill(0,16,32);
  records.push(record);
  outputs.push(Buffer.from(src.subarray(12,28)));
}
const cross=C.crossing(readFileSync('build/contact.wasm'),capture);
const rows=csv('data/aa-dor.csv').map(row=>row.map(Number));
const {groups,primary,secondary,period,epoch}=C.measure(rows,cross);
assert.deepEqual([groups,primary.length,secondary.length],[82,80,82]);
close(epoch,1599.9935928835,1e-9);
close(period,.26153971308,1e-10);

// The reference independently groups and interpolates in double precision.
const ref=JSON.parse(execFileSync('python3',['tests/contact.py','--json'],{encoding:'utf8'}));
let worst=0;
for(const [name,set] of Object.entries({primary,secondary})){
  assert.equal(set.length,ref[name].length);
  for(const [i,{n,t,entry,exit}] of set.entries()){
    const [cycle,expected]=ref[name][i];
    assert.equal(n,cycle);
    assert.ok(entry<t && t<exit);
    close((t-(entry+exit)/2)*day,0,.0001);
    worst=Math.max(worst,Math.abs(t-expected)*day);
  }
}
assert.ok(worst<.002,`Largest time difference ${worst} s`);
close(offset(primary,clocks.kilkenny),2.145187,.002);
close(offset(primary,clocks.primary)/60,114.369618,.00004);
close(offset(secondary,clocks.secondary)/60,114.513475,.00004);
close(offset(primary,clocks.catalog),-.01938,.002);
for(const [days,p,s] of [[2633,-7.91337,-6.50118],[2650,-.77677,.58880],[2667,6.35982,7.67879]]){
  close(offset(primary,clocks.primary,days),p,.002);
  close(offset(secondary,clocks.secondary,days),s,.002);
}

const sweep=C.dates({primary,secondary});
assert.equal(new Set(sweep.map(d=>d.shift)).size,400);
assert.ok(sweep.every(({shift})=>shift>=2619&&shift<=3018));
assert.deepEqual(sweep.slice(0,3).map(d=>d.shift),[2650,2667,2633]);
assert.equal(sweep.filter(d=>d.score<120).length,18);

const {pre,post,predictions,residuals}=C.split(rows,cross);
assert.deepEqual([pre.primary.length,post.primary.length,predictions.length,residuals.length],
                 [36,44,44,44]);
for(const [i,event] of [...pre.primary,...post.primary].entries()){
  close((event.t-ref.primary[i][1])*day,0,.002);
  if(i<36)continue;
  const guess=predictions[i-36];
  assert.equal(guess.n,ref.primary[i][0]);
  close((guess.t-(pre.epoch+guess.n*pre.period))*day,0,.0001);
  close(residuals[i-36],(ref.primary[i][1]-guess.t)*day,.002);
}
close(Math.min(...residuals),-5.03,.005);
close(median(residuals),3.64,.005);
close(Math.max(...residuals),11.04,.005);

// Check alternate brightness fractions, retaining all accepted events.
for(const [a,count,minutes] of [[.7,81,114.37957],[.75,81,114.37162],
                                 [.85,81,114.38705],[.9,80,114.38735]]){
  const r=C.measure(rows,cross,a).primary;
  assert.equal(r.length,count);
  close(offset(r,clocks.primary)/60,minutes,.00005);
}
for(const [b,count,minutes] of [[.995,82,114.49311],[1,82,114.50535],[1.005,82,114.50171],
                                 [1.015,81,114.49208],[1.02,81,114.53544]]){
  const r=C.measure(rows,cross,.8,b).secondary;
  assert.equal(r.length,count);
  close(offset(r,clocks.secondary)/60,minutes,.00005);
}

// Published ground-based timestamps are full BJD in the source table.
// Reference signed medians in seconds, computed with decimal arithmetic.
const ground=csv('data/ground.csv').map(([source,bjd,error])=>{
  assert.ok(Number(error)>0);
  return {source,t:Number(bjd)-2457000};
});
assert.equal(ground.length,183);
assert.ok(ground.slice(1).every((e,i)=>e.t>ground[i].t));
assert.equal(new Set(ground.map(e=>C.nearest(e.t,clocks.kilkenny))).size,183);
for(const [source,count,k,p,shifted] of [
  ['K11',13,-.400939,6851.862783,-11.091082],
  ['SW',163,-5.973048,6849.622855,-13.331010],
  ['K14',7,1.508242,6858.409432,-4.544433],
  ['all',183,-3.714379,6850.727133,-12.226732]
]){
  const data=ground.filter(e=>source==='all'||source===e.source);
  assert.equal(data.length,count);
  close(offset(data,clocks.kilkenny),k,.001);
  close(offset(data,clocks.primary),p,.001);
  close(offset(data,clocks.primary,2650),shifted,.001);
}
const groundErrors=ground.map(({t})=>C.error(t,clocks.primary));
close(Math.min(...groundErrors),6820.038804,.001);
close(Math.max(...groundErrors),6881.537330,.001);

// Native and Wasm must also agree on acceptance at either bracket.
// The contract permits missing samples inside the dip, away from its edges.
const measured=records.length;
function synthetic(times,values,expected){
  const result=cross(times.map((s,i)=>[s/day,values[i]]),1,0);
  if(!expected)return assert.equal(result,null);
  for(const [i,key] of ['entry','exit','t'].entries())
    close(result[key]*day,expected[i],.0001);
}
const regular=[-240,-120,0,120,240],dip=[1.25,.75,.5,.75,1.25];
synthetic(regular,dip,[-180,180,0]);
synthetic(regular,[1.25,.75,.5,.75,1.75],[-180,150,-15]);
synthetic(regular,[1,.75,.5,.75,1],[-240,240,0]);
synthetic([-246,-120,0,120,246],dip,[-183,183,0]);
synthetic([-360,-240,0,240,360],dip,[-300,300,0]);
synthetic([-247,-120,0,120,240],dip);
synthetic([-240,-120,0,120,247],dip);
synthetic([-120,-120,0,120,240],dip);
synthetic([-240,-120,0,120,119],dip);
synthetic(regular,[.75,.75,.75,1,1]);
synthetic(regular,[1,1,.75,.75,.75]);
synthetic(regular,[1,.75,1,.75,1]);
synthetic(regular,[1,1,1,1,1]);
for(let n=0;n<5;n++)synthetic(regular.slice(0,n),dip.slice(0,n));
const long=Array.from({length:32},(_,i)=>120*i);
synthetic(long,[1.25,...Array(30).fill(.75),1.25],[60,3660,1860]);
synthetic([...long,3840],[1.25,...Array(31).fill(.75),1.25]);

const native='./build/contact-native';
const actual=execFileSync(native,[],{input:Buffer.concat(records)});
assert.equal(actual.length,16*records.length);
for(const [i,expected] of outputs.entries())
  assert.ok(actual.subarray(16*i,16*i+16).equals(expected),`Different bytes in record ${i}`);
const tooLong=Buffer.alloc(292);
tooLong.writeUInt32LE(33);
for(const input of [Buffer.alloc(292),tooLong,records[0].subarray(0,291)]){
  const p=spawnSync(native,[],{input});
  assert.equal(p.status,1);
  assert.equal(p.stdout.length,0);
}
console.log(`${measured} measured and ${records.length-measured} synthetic contact records match native bytes.`);
console.log(`162 times within ${worst.toPrecision(3)} s of Python. Gap predictions and 183 ground times checked.`);
