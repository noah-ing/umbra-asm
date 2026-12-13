// Post-reveal sensitivity audit. Run with the checkout as the working directory.
// node tests/robustness.mjs [directory-of-pinned-FITS] [--omit]
// No saved periods or reference centers. Only Q1 and Q6 enter scan() and rank().
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runInThisContext} from 'node:vm';
import assert from 'node:assert/strict';
import {join} from 'node:path';

const args=process.argv.slice(2), directory=args.find(a=>!a.startsWith('--'));
const source=['transit','forest'].map(k=>readFileSync('web/'+k+'.js','utf8')).join('\n');
const {Transit,Outliers}=runInThisContext(source+'\n({Transit,Outliers})');
const scan=Transit.create(readFileSync('build/transit.wasm'));
const rank=Outliers.create(readFileSync('build/forest.wasm'));
const hash=buf=>createHash('sha256').update(buf).digest('hex');
const avg=a=>a.reduce((s,x)=>s+x,0)/a.length;
function median(a){
  const b=[...a].sort((x,y)=>x-y);
  return (b[b.length>>1]+b[(b.length-1)>>1])/2;
}

// A minimal reader specific to the three hash-checked FITS products. The
// Lightkurve Q2 export calls its corrected flux FLUX. Use numerical BKJD.
function unpack(raw){
  let offset=0;
  function header(){
    const fields={};
    for(;;){
      const card=raw.toString('ascii',offset,offset+80);
      offset+=80;
      assert.equal(card.length,80);
      const key=card.slice(0,8).trim();
      if(key==='END')break;
      if(card[8]==='=')fields[key]=card.slice(10).split('/')[0].replaceAll("'","").trim();
    }
    offset=Math.ceil(offset/2880)*2880;
    return fields;
  }
  assert.equal(+header().NAXIS,0);
  const h=header(), columns={};
  assert.equal(h.XTENSION,'BINTABLE');
  let size=0;
  for(let i=1;i<=+h.TFIELDS;i++){
    const name=h['TTYPE'+i], type=h['TFORM'+i];
    assert.ok(['D','J','E'].includes(type));
    columns[name]={at:size,type};
    size+=type==='D'?8:4;
  }
  assert.equal(+h.NAXIS1,size);
  const {TIME:t,SAP_QUALITY:q}=columns, f=columns.PDCSAP_FLUX??columns.FLUX;
  assert.deepEqual([t.type,f.type,q.type],['D','E','J']);
  const pairs=[];
  for(let i=0;i<+h.NAXIS2;i++){
    const row=offset+i*size;
    const time=raw.readDoubleBE(row+t.at), flux=raw.readFloatBE(row+f.at);
    if(raw.readInt32BE(row+q.at)===0&&Number.isFinite(time)&&Number.isFinite(flux)&&flux>0)
      pairs.push([time,flux]);
  }
  const origin=pairs[0][0], scale=median(pairs.map(p=>p[1]));
  return {origin,rows:pairs.map(([t,y])=>[t-origin,y/scale])};
}

function load(name){
  const data=readFileSync('data/'+name+'.csv','utf8');
  const meta=JSON.parse(readFileSync('data/'+name+'.json','utf8'));
  assert.equal(hash(data),meta.csv_sha256);
  const rows=data.trim().split('\n').slice(1).map(s=>s.split(',').map(Number));
  const csv={origin:meta.time_origin_bkjd,rows};
  if(!directory)return {csv};
  const raw=readFileSync(join(directory,meta.product));
  assert.equal(hash(raw),meta.fits_sha256);
  const fits=unpack(raw);
  assert.equal(rows.length,fits.rows.length);
  const dt=Math.max(...rows.map(([t],i)=>Math.abs(t+csv.origin-fits.rows[i][0]-fits.origin)));
  const df=Math.max(...rows.map(([,y],i)=>Math.abs(y-fits.rows[i][1])));
  console.log(name,'maximum CSV differences',dt*86400000,'ms and',df*1e6,'ppm');
  return {csv,fits};
}

function centers({origin,rows},count){
  const found=rank(rows,scan(rows),2026).peaks.slice(0,count);
  assert.equal(found.length,count);
  return found.map(p=>({time:origin+p.t,width:p.width})).sort((a,b)=>a.time-b.time);
}

// Recompute the clock, coverage and comparison depths independently of web/clock.js.
function checker(q2){
  const points=q2.rows.map(([t,y])=>[t+q2.origin,(y-1)*1e6]);
  const pools=new Map();
  function depth(time,width){
    const left=[],inside=[],right=[];
    for(const [t,y] of points){
      const d=t-time;
      if(Math.abs(d)<=width/2)inside.push(y);
      else if(Math.abs(d)<=3*width/2)(d<0?left:right).push(y);
    }
    if(left.length<3||inside.length<5||right.length<3)return null;
    return (avg(left)+avg(right))/2-avg(inside);
  }
  return peaks=>{
    const [a,b,c]=peaks.map(p=>p.time), width=peaks[0].width;
    const cycles=Math.round((c-a)/(c-b)), period=(c-a)/cycles;
    assert.ok(a<b&&b<c&&cycles>=2&&period>1);
    if(!pools.has(width))pools.set(width,points.map(([t])=>depth(t,width)).filter(y=>y!==null));
    const pool=pools.get(width), events=[];
    for(let k=Math.ceil((points[0][0]-a)/period);a+k*period<=points.at(-1)[0];k++){
      const ppm=depth(a+k*period,width);
      events.push({ppm,asDeep:ppm===null?null:pool.filter(y=>y>=ppm).length});
    }
    return {cycles,period,events,eligible:pool.length};
  };
}

function report(label,trials){
  const covered=trials.filter(t=>t.events.length===2&&t.events.every(e=>e.ppm!==null));
  console.log(label,covered.length,'of',trials.length,'with both windows covered');
  assert.equal(covered.length,trials.length);
  for(const t of trials)assert.deepEqual([t.cycles,t.eligible],[10,3260]);
  const range=a=>[Math.min(...a),Math.max(...a)];
  console.log('period in days',range(trials.map(t=>t.period)));
  for(const i of [0,1])console.log('window',i+1,'ppm',range(trials.map(t=>t.events[i].ppm)),
    'as deep out of 3260',range(trials.map(t=>t.events[i].asDeep)));
}

const records=['kepler-10','kepler-10-q6','kepler-10-q2'].map(load);
let csvCenters;
for(const kind of directory?['csv','fits']:['csv']){
  const [q1,q6,q2]=records.map(r=>r[kind]), check=checker(q2);
  const peaks=[...centers(q1,1),...centers(q6,2)];
  if(kind==='csv')csvCenters=peaks;
  else console.log('CSV clock on FITS Q2',check(csvCenters));
  const baseline=check(peaks);
  console.log(kind,peaks,baseline);
  assert.deepEqual(baseline.events.map(e=>e.asDeep),[5,1]);
  const shifts=[], omitted=[];
  for(const [j,peak] of peaks.entries()){
    const {origin,rows}=j===0?q1:q6;
    const cadence=median(rows.slice(1).map(([t],i)=>t-rows[i][0]));
    for(const move of [-cadence,cadence]){
      const changed=peaks.slice();
      changed[j]={...peak,time:peak.time+move};
      shifts.push(check(changed));
    }
    if(!args.includes('--omit'))continue;
    // Drop one retained central reading at a time, keeping normalization
    // fixed. Rerun the affected quarter's entire search and ranking.
    for(const [i,[t]] of rows.entries()){
      if(Math.abs(t+origin-peak.time)>peak.width/2)continue;
      const copy=rows.slice();
      copy.splice(i,1);
      const fit=centers({origin,rows:copy},j===0?1:2);
      omitted.push(check(j===0?[...fit,...peaks.slice(1)]:[peaks[0],...fit]));
    }
  }
  report(kind+' single center ±1 median cadence',shifts);
  if(args.includes('--omit')){
    assert.equal(omitted.length,kind==='csv'?31:36);
    report(kind+' single point omitted',omitted);
  }
}
