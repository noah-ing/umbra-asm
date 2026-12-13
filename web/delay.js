/* Secondary delay. All three eclipses must be present in the same orbit. */
function Delay(){
  const data=Contacts.measure(bank.binary,Contacts.crossing(decode('contact')));
  const events=Lag.triplets(data), segments=Lag.strata(events);
  const lags=events.map(e=>e.lag), mean=Lag.mean(lags);
  const compute=Lag.kernel(decode('blocks'));
  const blockSizes=[1,4,8], control=$('lagPick');
  let selected=Number(control.value)-1, block=1, strip;
  control.max=events.length;
  const header=document.createElement('strong');
  header.textContent=Math.abs(mean).toFixed(2)+' seconds';
  $('delayHeading').replaceChildren(header,mean>0?' late':' early');
  readout('lagValues',[
    ['Mean delay',sign(mean)+' s'],
    ['Median',sign(Contacts.median(lags))+' s'],
    [segments[0].length+' before gap',sign(Lag.mean(segments[0]))+' s'],
    [segments[1].length+' after gap',sign(Lag.mean(segments[1]))+' s']
  ]);
  const later=lags.filter(x=>x>0).length;
  note('lagSummary',later+' shallow eclipses came late and '+(lags.length-later)+' came early. Orange shows the mean. The horizontal axis counts orbits. Tap a dot to inspect a single measurement.');

  function trio(){
    const event=events[selected],{w,h,line,text,dot}=paper('lagTrio');
    note('lagOrbit','Orbit '+event.n);
    note('lagCount',(selected+1)+' / '+events.length);
    note('lagSelected',Math.abs(event.lag).toFixed(2)+' s '+(event.lag>0?'late':'early'));
    const step=(w-10)/3,base=h-26,top=34;
    for(const [i,eventPart] of [event.start,event.middle,event.end].entries()){
      const left=5+i*step+5,right=left+step-10,mid=(left+right)/2;
      const X=t=>left+(.5+(t-eventPart.t)*1440/36)*(right-left);
      const Y=v=>base-(base-top)*(i===1?(v-.944)/.14:(v-.59)/.43);
      const color=i===1?warm:cold;
      text(['DEEP','SHALLOW','DEEP'][i],mid,16,color,'center',11);
      const level=Y(i===1?1.01:.8);
      line(left,base,right,base,grid);line(left,level,right,level,'#435056',1,[3,4]);
      line(mid,top,mid,base,color,1);
      const t=eventPart.t;
      for(const [time,v] of bank.binary){
        if(time<t-18/1440)continue;
        if(time>t+18/1440)break;
        dot(X(time),Y(v),Math.min(2.75,step/51),ink);
      }
      for(const x of [eventPart.entry,eventPart.exit])dot(X(x),level,3.5,color);
      text('−18',left+5,h-12,dim,'left',9);text('+18',right-5,h-12,dim,'right',9);
      text('min',mid,h-12,dim,'center',9);
    }
  }
  function orbits(){
    strip=graph('lagStrip',[0,92],[-25,36],{left:34,top:24,xTicks:[0,15,30,45,60,75,90],yTicks:[-20,-10,0,10,20,30]});
    const {X,Y,line,dot,band,left,right,top,base,text}=strip;
    const a=events[segments[0].length-1].n+.5,b=events[segments[0].length].n-.5;
    band(a,b,'#d3edff0c');text('GAP',X((a+b)/2),13,dim,'center',10);
    const cursor=X(events[selected].n);
    line(cursor,top,cursor,base,'#d5e1e475',1,[2,4]);
    line(left,Y(mean),right,Y(mean),warm,1.4);
    for(const [i,e] of events.entries()){
      dot(X(e.n),Y(e.lag),selected===i?3.4:2.3,selected===i?warm:cold);
      if(selected===i)dot(X(e.n),Y(e.lag),6.6,ink,true);
    }
  }
  function histogram(){
    toggle('lagBlock',block);
    const draws=compute(segments,blockSizes[block]);
    const [lo,hi]=Lag.interval(draws);
    const from=-2,to=12,step=.25;
    const bins=new Uint32Array((to-from)/step);
    for(const value of draws)bins[Math.floor((value-from)/step)]++;
    const max=Math.max(...bins);
    const g=graph('lagHist',[from,to],[0,max*1.08],{left:16,top:29,xTicks:[0,2,4,6,8,10],yTicks:[]});
    const {c,X,Y,text,line,top,base}=g;
    g.band(lo,hi,'#93dbff0d');
    bins.forEach((n,i)=>{
      const x=from+i*step;
      c.fillStyle=x+.5*step>=lo&&x+.5*step<=hi?cold:'#4c6066';
      c.fillRect(X(x)+.5,Y(n),Math.max(1,X(x+step)-X(x)-1),base-Y(n));
    });
    line(X(mean),top,X(mean),base,warm,1.8);
    text('MIDDLE 95%',X(5),14,ink,'center',10);
    text(sign(lo)+' s',X(lo)-3,14,cold,'right',11);
    text(sign(hi)+' s',X(hi)+3,14,cold,'left',11);
    note('lagBand','The middle 95% of the resampled means run from '+sign(lo)+' to '+sign(hi)+' s. Each bar spans a quarter second. These are repeated draws from the same 78 measurements.');
  }

  function pick(i){
    selected=i;control.value=i+1;
    control.setAttribute('aria-valuetext','Orbit '+events[i].n+', delay '+sign(events[i].lag)+' seconds');
    trio();orbits();
  }
  $('lagStrip').onclick=e=>{
    const n=strip.invert(pointer(e)[0]);
    pick(events.reduce((best,e,i)=>Math.abs(n-e.n)<Math.abs(n-events[best].n)?i:best,0));
  };
  control.oninput=()=>pick(Number(control.value)-1);
  select('lagBlock',i=>{block=i;histogram();});
  $('lagSave').onclick=()=>{
    const rows=['cycle,deep_btjd,shallow_btjd,next_deep_btjd,halfway_btjd,delay_seconds'];
    for(const {n,start,middle,end,halfway,lag} of events)
      rows.push([n,...[start.t,middle.t,end.t,halfway].map(x=>x.toFixed(10)),lag.toFixed(5)].join(','));
    download(new Blob([rows.join('\r\n')+'\r\n'],{type:'text/csv'}),'AA-DOR-78.csv');
  };
  function draw(){pick(selected);histogram();}
  return {enter:draw,resize:draw};
}
