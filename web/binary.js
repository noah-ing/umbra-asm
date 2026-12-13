/* A post-test diagnostic on one object. Use the published period and
   the measured center of the deep primary eclipse in this sector. */
function foldBinary(observations,windows,scanner){
  const period=.2615397323, origin=observations[0][0];
  const rows=observations.map(([t,y])=>[t-origin,y]);
  const fitted=scanner.fit(rows,period);
  const epoch=origin+fitted.epoch;
  const split=t=>{
    const turns=(t-epoch)/period;
    const cycle=Math.floor(turns);
    return {cycle,minutes:(turns-cycle-.5)*period*1440};
  };
  const peaks=windows.map(w=>({...split(w.btjd),btjd:w.btjd}));
  const selected=new Set(peaks.map(p=>p.cycle));
  const values=observations.map(([t,y])=>{
    const {minutes,cycle}=split(t);
    const phase=minutes/(period*1440)+.5;
    return {minutes,cycle,phase:phase>.85?phase-1:phase,y:100*(y-1),selected:selected.has(cycle)};
  });
  const controls=values.filter(p=>!p.selected&&Math.abs(p.minutes)<36);
  const median=arr=>{
    arr.sort((a,b)=>a-b);
    return .5*(arr[arr.length>>1]+arr[(arr.length-1)>>1]);
  };
  const bins=[];
  for(let i=-34;i<=34;i+=2){
    const points=controls.filter(p=>Math.abs(p.minutes-i)<1);
    if(points.length)bins.push([i,median(points.map(p=>p.y)),points.length]);
  }
  return {epoch,period,values,peaks,bins,other:new Set(controls.map(p=>p.cycle)).size};
}

function Binary(){
  const star=bank.nine.find(r=>r.tic===425064757);
  const {epoch,period,values,peaks,bins,other}=foldBinary(bank.binary,star.windows,Transit.create(decode('transit')));
  const offsets=peaks.map(e=>e.minutes),lo=Math.min(...offsets),hi=Math.max(...offsets);
  let mode=1,active=false;
  note('aaSpread',(hi-lo).toFixed(2));
  readout('aaMeasure',[
    ['Record',number(values.length)+' samples'],
    ['Orbital period',(period*24).toFixed(3)+' h'],
    ['Earliest pick','+'+lo.toFixed(2)+' min'],
    ['Latest pick','+'+hi.toFixed(2)+' min'],
    ['Other orbits',other]
  ]);
  function orbit(){
    const g=graph('orbitData',[-.15,.85],[-43,10],{left:40,xTicks:[0,.25,.5,.75],yTicks:[-40,-30,-20,-10,0,10]});
    const {X,Y,band,text,c,line}=g;
    g.clip(()=>{
      band(.5-36/(period*1440),.5+36/(period*1440),'#96ddeb10');
      c.fillStyle='#9ad9ee5c';
      for(const p of values)c.fillRect(X(p.phase)-.8,Y(p.y)-.85,1.6,1.7);
      for(const [i,p] of peaks.entries()){
        g.dot(X(.5+p.minutes/(period*1440)),Y((star.windows[i].values[12]-1)*100),3.2,warm);
      }
    });
    line(X(.038),Y(-25),X(.055),Y(-25),dim);
    text('Primary',X(.059),Y(-25),ink);
    line(X(.5),Y(-4),X(.5),Y(-10),dim);
    text('Secondary',X(.5),Y(-13),cold,'center');
  }
  function compare(i){
    mode=i;toggle('exclude',mode);
    const g=graph('egress',[-36,36],[-5,8.5],{left:40,xTicks:[-32,-16,0,16,32],yTicks:[-4,0,4,8]});
    const {X,Y,c,trace,dot}=g;
    g.clip(()=>{
      if(i===1)g.band(lo,hi);
      if(i!==0){
        c.fillStyle='#a1e1f631';
        for(const p of values){
          if(Math.abs(p.minutes)>36||p.selected)continue;
          c.fillRect(X(p.minutes)-.8,Y(p.y)-.8,1.6,1.6);
        }
        trace(bins,cold,2);
      }
      if(i!==2){
        for(const [j,peak] of peaks.entries()){
          const data=values.filter(p=>p.selected&&p.cycle===peak.cycle&&Math.abs(p.minutes)<38);
          const line=[];
          for(const p of data){
            if(line.length&&p.minutes-line.at(-1)[0]>2.5)line.push(null);
            line.push([p.minutes,p.y]);
          }
          trace(line,i===0?'#ff9162ac':'#ff916259',1);
          dot(X(peak.minutes),Y((star.windows[j].values[12]-1)*100),3.35,warm);
        }
      }
    });
    note('egressKey',[
      'Orange traces follow the five selected orbits. The dots mark the local peaks. Time is in minutes from half an orbit after the primary eclipse.',
      'The five orange peaks coincide with the recovery in the other orbits. The blue line is their two-minute median. Zero marks half an orbit.',
      'All five selected orbits are gone. The remaining measurements and their two-minute medians still show the eclipse and the sharp recovery.'
    ][i]);
  }
  function draw(){if(active){orbit();compare(mode);}}
  select('exclude',compare);
  return {enter(){active=true;draw();},leave(){active=false;},resize:draw};
}
