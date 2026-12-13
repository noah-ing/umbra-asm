/* Numeric data only cross the worker boundary. In particular, the solver
   receives no target name, coordinate, file metadata or reference period. */
function reduceLight({rows,transit,forest,pair}){
  const scan=Transit.create(transit);
  if(pair){
    const rank=Outliers.create(forest);
    return pair.map(series=>{
      const fit=scan(series);
      return {shortPeriod:fit.period,...rank(series,fit)};
    });
  }
  const fit=scan(rows);
  const nullFit=scan(Transit.shuffle(rows));
  let validation=null;
  try{ validation=scan.holdout(rows); }
  catch(e){ if(!(e instanceof RangeError))throw e; }
  const anomalies=Outliers.create(forest)(rows,fit);
  return {fit,nullFit,validation,anomalies};
}
function fromCSV(text){
  if(text.length>2*1024*1024)throw Error('CSV files can be up to 2 MiB.');
  const lines=text.trim().split(/\r?\n/);
  if(/^(time_days|time)\s*,\s*flux$/i.test(lines[0]))lines.shift();
  if(lines.length<32||lines.length>8192)throw Error('Supply 32 to 8,192 samples.');
  const rows=[],flux=[];
  const decimal=/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;
  for(const line of lines){
    const fields=line.split(',').map(s=>s.trim());
    if(fields.length!==2||fields.some(s=>!decimal.test(s)||!Number.isFinite(+s)))throw Error('Expected two numeric columns, time_days,flux.');
    const [t,y]=fields.map(Number);
    if(Math.abs(t)>1e8||y<1e-20||y>1e24)throw Error('Check that days and positive stellar flux are in range.');
    if(rows.length && t<=rows[rows.length-1][0])throw Error('Times must be strictly increasing.');
    rows.push([t,y]);flux.push(y);
  }
  const origin=rows[0][0];
  flux.sort((a,b)=>a-b);
  const median=(flux[flux.length>>1]+flux[(flux.length-1)>>1])/2;
  return {origin,rows:rows.map(([t,y])=>[t-origin,y/median]),target:'Local CSV',mission:'CSV'};
}
function checkSampling(rows){
  if(rows.length<32||rows.length>8192)throw Error('Supply 32 to 8,192 samples after binning.');
  const span=rows[rows.length-1][0]-rows[0][0];
  if(!(span>1)||span>3650)throw Error('Time must cover more than one day and at most 3,650 days.');
  for(let i=0;i<rows.length;i++){
    const [t,y]=rows[i];
    if(!Number.isFinite(t)||!Number.isFinite(y)||!(y>0&&y<=1000))throw Error('Check the time and normalized flux values.');
    if(i&&t-rows[i-1][0]<.00049)throw Error('Please bin measurements to at least 43 seconds apart.');
  }
}
function replay(windows,count){
  const events=windows.slice(0,count);
  const groups=events.map(e=>e.points.filter(([x])=>Math.abs(x)<=1.4).map(p=>p[1]));
  const flux=groups.flat();
  const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
  return {events,inside:flux.length,depth:-mean(flux),dimmer:groups.filter(a=>mean(a)<0).length};
}
