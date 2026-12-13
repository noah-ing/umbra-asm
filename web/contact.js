/* An eclipse center from two crossings of the same flux level.
   Keep absolute times in double precision. Only local seconds enter SSE. */
const Contacts=(()=>{
  const day=86400;
  const median=a=>{
    const v=a.slice().sort((x,y)=>x-y);
    return (v[v.length>>1]+v[(v.length-1)>>1])/2;
  };
  // All references are BJD(TDB) minus 2,457,000, or the published
  // BJD on that scale. Never substitute trial epochs during the fit.
  const clocks={
    primary:[-1318.0846307,.2615397323],
    secondary:[-1317.953798,.261539724],
    kilkenny:[-13803.65076,.2615397365],
    catalog:[1598.4243477344564,.2615397325647817]
  };
  const nearest=(t,[epoch,p],shift=0)=>epoch+shift+p*Math.round((t-epoch-shift)/p);
  const error=(t,c,shift=0)=>(t-nearest(t,c,shift))*day;
  const offset=(events,c,shift=0)=>median(events.map(e=>error(e.t,c,shift)));
  function crossing(binary,record){
    const k=new WebAssembly.Instance(new WebAssembly.Module(binary)).exports;
    const block=new Float32Array(k.memory.buffer,0,72), valid=new Uint32Array(k.memory.buffer,12,1);
    return (points,level,anchor)=>{
      if(!points.length||points.length>32)return null;
      block.fill(0);block.set([level,126,.5]);
      points.forEach(([t,v],i)=>{block[8+2*i]=(t-anchor)*day;block[9+2*i]=v;});
      k.contact(points.length);
      if(record)record(points.length,block);
      if(!valid[0])return null;
      return {t:anchor+block[6]/day,entry:anchor+block[4]/day,exit:anchor+block[5]/day};
    };
  }
  function fit(events){
    const mean=k=>events.reduce((s,e)=>s+e[k],0)/events.length;
    const n=mean('n'),t=mean('t');
    let a=0,b=0;
    for(const e of events){a+=(e.n-n)*(e.t-t);b+=(e.n-n)**2;}
    const period=a/b;
    return [t-period*n,period];
  }
  function measure(rows,cross,a=.8,b=1.01){
    // Number the deep events by rough spacing, even if a wing is missing.
    const groups=[];
    rows.forEach(([t,v],i)=>{
      if(v>=a)return;
      if(!groups.length||t-rows[groups.at(-1).at(-1)][0]>.05)groups.push([]);
      groups.at(-1).push(i);
    });
    const rough=groups.map(g=>g.reduce((s,i)=>s+rows[i][0],0)/g.length);
    const spacing=median(rough.slice(1).map((t,i)=>t-rough[i]));
    function take(indices,level,n,anchor){
      if(!indices.length)return null;
      const points=rows.slice(Math.max(0,indices[0]-1),indices.at(-1)+2);
      const event=cross(points,level,anchor);
      return event&&{n,...event};
    }
    const primary=groups.map((g,i)=>take(g,a,Math.round((rough[i]-rough[0])/spacing),rough[i])).filter(Boolean);
    const [epoch,period]=fit(primary);
    const secondary=[];
    let start=0;
    for(let n=Math.floor((rows[0][0]-epoch)/period);n<Math.ceil((rows.at(-1)[0]-epoch)/period);n++){
      const center=epoch+(n+.5)*period, half=13/1440;
      while(start<rows.length&&rows[start][0]<=center-half)start++;
      const ix=[];
      for(let j=start;j<rows.length&&rows[j][0]<center+half;j++)if(rows[j][1]<b)ix.push(j);
      const e=take(ix,b,n,center);
      if(e)secondary.push(e);
    }
    return {epoch,period,primary,secondary,groups:groups.length};
  }
  // Test the early segment only. Extrapolate by integer cycles to the
  // end of the sampled interval before pairing with later measurements.
  function split(rows,cross){
    let j=1;
    for(let i=2;i<rows.length;i++)if(rows[i][0]-rows[i-1][0]>rows[j][0]-rows[j-1][0])j=i;
    const pre=measure(rows.slice(0,j),cross),post=measure(rows.slice(j),cross);
    const predictions=[];
    for(let n=pre.primary.at(-1).n+1;pre.epoch+n*pre.period<=rows.at(-1)[0];n++){
      const t=pre.epoch+n*pre.period;
      if(t>=rows[j][0])predictions.push({t,n});
    }
    const residuals=predictions.map(({t},i)=>day*(post.primary[i]?.t-t));
    if(predictions.length!==post.primary.length||residuals.some(x=>!Number.isFinite(x)))throw Error('Unpaired eclipse');
    return {pre,post,predictions,residuals};
  }
  // Retrospective comparison. Only shift both epochs by whole days.
  // Rank by the larger absolute median, keeping the two event types apart.
  function dates(r){
    const start=Math.ceil(1300-clocks.primary[0]);
    return Array.from({length:400},(_,i)=>{
      const shift=start+i;
      const a=offset(r.primary,clocks.primary,shift);
      const b=offset(r.secondary,clocks.secondary,shift);
      return {shift,a,b,score:Math.max(Math.abs(a),Math.abs(b))};
    }).sort((p,q)=>p.score-q.score);
  }
  return {median,clocks,nearest,error,offset,crossing,measure,fit,split,dates};
})();
