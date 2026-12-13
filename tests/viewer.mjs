// Exercise the packed browser code without browser APIs or external packages.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {runInThisContext,runInNewContext} from 'node:vm';

const page=readFileSync('docs/index.html','utf8');
const code=page.split('<script>')[1].split('</script>')[0];
const ids=Array.from(page.matchAll(/\bid="([\w-]+)"/g),m=>m[1]);
assert.equal(new Set(ids).size,ids.length);
for(const [,id] of code.matchAll(/(?<![.])\b(?:note|paper|readout|select|toggle|graph)\('([\w-]+)'/g)){
  if(id)assert.ok(ids.includes(id),id);
}
for(const [,id] of code.matchAll(/\$\('([\w-]+)'\)/g))assert.ok(ids.includes(id),id);
assert.ok(!page.includes('__PROGRAM__'));
const {bank,decode,flyby,stripe,fromCSV,checkSampling,replay}=runInThisContext(
  code.slice(0,code.lastIndexOf('try{boot();'))+
  '\n({bank,decode,flyby,stripe,fromCSV,checkSampling,replay})');
for(const id of ['transit','optics','forest','pulse','recorder','contact','blocks']){
  assert.deepEqual(Buffer.from(decode(id)),readFileSync('build/'+id+'.wasm'));
}
const k=new WebAssembly.Instance(new WebAssembly.Module(decode('optics'))).exports;
const times=[0,.5,3.747,8.69,13.724,18,23.703,29.501,33.677,36.49,41,43.658,47.999,48];
const cameras=JSON.parse(execFileSync('python3',['-c',
  'from tools.cinema import camera;import json;print(json.dumps([camera(t) for t in '+JSON.stringify(times)+']))']));
let pixels=0;
times.forEach((t,i)=>{
  const params=flyby(t);
  assert.deepEqual(params.slice(0,6),cameras[i].map(x=>+x.toFixed(7)));
  const args=[128,64,...params.slice(0,6).map(x=>x.toFixed(7))];
  const ppm=execFileSync('build/umbra',args.map(String)).subarray(-128*64*3);
  const rgba=stripe(k,params,128,64,0,64);
  for(let j=0;j<ppm.length;j++)assert.equal(rgba[j+Math.floor(j/3)],ppm[j]);
  pixels+=128*64;
});
assert.ok(bank.credits[0].includes('Olaf Frohn'));
assert.equal(bank.k10.length,1432);assert.equal(bank.hat.length,2840);
assert.equal(bank.stars.length,4989);
const result=replay(bank.stack.windows,14);
assert.equal(result.inside,77);assert.equal(result.dimmer,11);assert.ok(Math.abs(result.depth-94.205)<.01);
assert.equal(bank.event.rows.length,21);
assert.equal(bank.tess.rows.length,16552);
assert.equal(bank.fields.length,5);
assert.equal(bank.ground.length,183);
assert.equal(bank.binary.length,15295);
const sample=fromCSV(readFileSync('data/kepler-10.csv','utf8'));
checkSampling(sample.rows);
assert.throws(()=>fromCSV('1,2'));
assert.throws(()=>fromCSV('time,flux\n'+('0,1\n').repeat(32)));
assert.throws(()=>fromCSV(('1,NaN\n').repeat(32)));
assert.throws(()=>checkSampling([[0,1],[1,1]]));
let solution;
const context={postMessage:r=>{assert.ok(!r.error,r.error);solution=r.solution;}};
runInNewContext(bank.reducer,context);
context.onmessage({data:{rows:bank.k10,transit:decode('transit'),forest:decode('forest')}});
assert.ok(Math.abs(solution.fit.period-.83746)<.00001);
assert.equal(solution.validation.dimmer,11);
assert.ok(Math.abs(solution.anomalies.peaks[0].t-7.1724)<.00001);
console.log('Packed viewer, worker, imported CSV, guided replay and '+pixels+' flyby pixels verified');
