// Optionally supply a directory containing the five original Kepler FITS.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const batch = fileURLToPath(new URL('../tools/batch.mjs',import.meta.url));
const metadata = key => JSON.parse(readFileSync('data/'+key+'.json','utf8'));
const temp = mkdtempSync(join(tmpdir(),'umbra batch '));

function run(files,status=0) {
  const p = spawnSync(process.execPath,[batch,...files],{cwd:temp,encoding:'utf8'});
  assert.equal(p.error,undefined);
  assert.equal(p.status,status,p.stderr || p.stdout);
  const records = p.stdout.trim().split('\n').map(line=>JSON.parse(line));
  assert.deepEqual(records.map(r=>r.file),files);
  return records;
}

function verify(r,period,windows,time) {
  assert.ok(Math.abs(r.search.period_days-period)<.001);
  assert.ok(r.search.explained>4*r.shuffled.explained);
  assert.equal(r.test.windows,windows);
  assert.equal(r.test.dimmer,windows);
  assert.ok(r.test.depth>0);
  const peaks=r.forest.peaks;
  assert.equal(peaks.length,5);
  assert.ok(Math.abs(peaks[0].t-time)<.03);
  assert.ok(peaks.every((p,i)=>p.score>0 && p.score<=1 && (!i||p.score<=peaks[i-1].score)));
}

// Artificial two-column photometry and a quality mask. One timestamp
// is discarded. The remaining record is too short for a holdout fit.
function tess() {
  const header = cards => Buffer.from((Object.entries(cards).map(([k,v])=>
    (k.padEnd(8)+'= '+v).padEnd(80)).join('')+'END').padEnd(2880),'ascii');
  const primary = header({SIMPLE:'T',BITPIX:8,NAXIS:0,TELESCOP:"'TESS'",SECTOR:4,TICID:45});
  const table = header({XTENSION:"'BINTABLE'",EXTNAME:"'LIGHTCURVE'",BITPIX:8,NAXIS:2,
    NAXIS1:16,NAXIS2:64,PCOUNT:0,GCOUNT:1,TFIELDS:3,TTYPE1:"'TIME'",TFORM1:"'D'",
    TTYPE2:"'PDCSAP_FLUX'",TFORM2:"'E'",TTYPE3:"'QUALITY'",TFORM3:"'J'",TIMEDEL:1/48});
  const body=Buffer.alloc(2880);
  for(let i=0;i<64;i++){
    body.writeDoubleBE(1300+i/48,16*i);
    body.writeFloatBE(i%24<3?990:1000,16*i+8);
  }
  body.writeInt32BE(1,12);
  return Buffer.concat([primary,table,body]);
}

try {
  const k10=resolve('data/kepler-10.csv'), hat=resolve('data/hat-p-7.csv');
  const [k,h]=run([k10,hat]);
  assert.equal(k.sha256,metadata('kepler-10').csv_sha256);
  assert.equal(k.time_origin_days,0);
  assert.equal(k.bjd_reference,null);
  verify(k,.83749,11,7.17);
  verify(h,2.20474,2,8.58);

  writeFileSync(join(temp,'big.csv'), Buffer.alloc(2097153));
  writeFileSync(join(temp,'bad.csv'),'not numeric\n');
  writeFileSync(join(temp,'star 1.FIT'),tess());
  const result=run(['missing.csv','big.csv','bad.csv','star.fits.gz','star 1.FIT'],1);
  assert.ok(result.slice(0,4).every(r=>r.error && !r.search));
  const t=result.at(-1);
  assert.deepEqual([t.mission,t.target,t.sector,t.raw,t.valid,t.samples],
                   ['TESS','TIC 45',4,64,63,63]);
  assert.equal(t.time_origin_days,1300+1/48);
  assert.equal(t.bjd_reference,2457000);
  assert.equal(t.test,null);
  assert.deepEqual(t.forest.peaks,[]);
  console.log('Batch JSONL, two Kepler CSVs, synthetic TESS and per-file error recovery passed');

  if(process.argv[2]){
    const inputs=[metadata('kepler-10'),metadata('hat-p-7'),...metadata('kepler-90i').quarters];
    const records=run(inputs.map(x=>resolve(process.argv[2],x.product)));
    for(const [i,r] of records.entries()){
      const x=inputs[i];
      assert.equal(r.sha256,x.fits_sha256);
      assert.equal(r.mission,'Kepler');
      assert.equal(r.quarter,x.quarter);
      assert.equal(r.raw,x.raw_samples);
      assert.equal(r.bjd_reference,2454833);
    }
    verify(records[0],.83749,11,7.17);
    verify(records[1],2.20474,2,8.58);
    console.log('Batch processing passed on all five original Kepler products');
  }
} finally { rmSync(temp,{recursive:true,force:true}); }
