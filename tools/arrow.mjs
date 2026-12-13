// Frozen whole-sector experiment. See docs/protocol.md for sample and scoring.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {compileFunction} from 'node:vm';

const setup=path=>readFileSync(new URL('../'+path,import.meta.url));
const {Fits,Pulse}=compileFunction(setup('web/fits.js')+'\n'+setup('web/pulse.js')+
    '\nreturn {Fits,Pulse}')();
const scan=Pulse.create(setup('build/pulse.wasm')).scan;
const sample=JSON.parse(setup('data/tess-sample.json'));
const directory=process.argv[2];
if(!directory)throw Error('Specify the directory holding the nine pinned FITS files.');
const hasControl=process.argv.includes('--control');
const digest=b=>createHash('sha256').update(b).digest('hex');

function classify(series){
  // No catalog IDs, absolute dates, sector numbers, filenames, assignment
  // bits, or reference labels are passed into the search.
  const {total,peaks,vote,sum}=scan(series,2,10);
  const back=peaks.filter(p=>p.delta<0).length;
  return {
    eligible:total,
    windows:peaks.map(p=>({index:p.i, day:p.t, peak_percent:p.peak, pairs:p.pairs.length,
      fast_gain:p.gain[0], slow_gain:p.gain[1]})),
    fast:vote, slow:back, difference:sum,
    weighted:peaks.length===5?Math.sign(sum):0,
    majority:peaks.length===5?Math.sign(vote-back):0
  };
}
function shuffle(rows,seed){
  let state=seed||1;
  function draw(){
    state^=state<<13;state^=state>>>17;state^=state<<5;
    return (state>>>0)/4294967296;
  }
  const flux=rows.map(r=>r[1]);
  for(let i=flux.length-1;i>0;i--){
    const j=Math.floor(draw()*(i+1));
    [flux[i],flux[j]]=[flux[j],flux[i]];
  }
  return rows.map(([t],i)=>[t,flux[i]]);
}

assert.equal(sample.files.length,9);
const results=[];
for(const f of sample.files){
  const raw=readFileSync(join(directory,f.product));
  assert.equal(digest(raw),f.sha256);
  const orientation=parseInt(digest('UMBRA\n'+f.sha256).slice(0,2),16)&1?-1:1;
  const result={tic:f.tic,sector:f.sector,orientation};
  try{
    const {rows,target,quarter}=Fits.read(Uint8Array.from(raw).buffer,{twoMinute:true});
    assert.equal(target,'TIC '+f.tic);
    assert.equal(quarter,f.sector);
    const input=orientation===1?rows:Pulse.flip(rows);
    Object.assign(result,{usable:rows.length},classify(input));
    if(hasControl){
      const count={total:64,weighted:0,majority:0};
      for(let trial=1;trial<=count.total;trial++){
        const random=classify(shuffle(input,(f.tic^Math.imul(trial,0x9e3779b9))>>>0));
        for(const key of ['weighted','majority'])count[key]+=Number(random[key]===orientation);
      }
      result.shuffled=count;
    }
  }catch(error){
    result.error=error.message;
  }
  results.push(result);
}
const out={total:results.length,results};
for(const key of ['weighted','majority']){
  out[key]=results.filter(r=>r[key]===r.orientation).length;
}
console.log(JSON.stringify(out,null,2));
