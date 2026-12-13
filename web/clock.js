/* Fit an event clock without access to the intervening light curve.
   Input times are barycentric days relative to a single common origin.
   Run each forest on its own observing quarter. */
const Clock=(()=>{
  function infer(early,later){
    const first=early.peaks[0],pair=later.peaks.slice(0,2);
    if(!first||pair.length<2)throw Error('Three ranked events required.');
    const a=early.origin+first.t;
    const [b,c]=pair.map(p=>later.origin+p.t).sort((x,y)=>x-y);
    if(!(a<b&&b<c))throw Error('Nonchronological events.');
    // Hypothesis: the two strongest later events are consecutive.
    const gap=c-b,n=Math.round((c-a)/gap);
    if(n<2)throw Error('Insufficient separation between records.');
    const period=(c-a)/n,miss=b-(a+(n-1)*period);
    return {epoch:a,period,cycles:n,gap,miss,centers:[a,b,c],width:first.width};
  }
  function measure(rows,t,width){
    // No learned mask on the test file. Fixed center, equal-width flanks.
    const half=width/2;
    let l=0,r=rows.length;
    while(l<r){const m=(l+r)>>1;if(rows[m][0]<t-3*half)l=m+1;else r=m;}
    const count=[0,0,0],sum=[0,0,0];
    for(let i=l;i<rows.length&&rows[i][0]<=t+3*half;i++){
      const dt=rows[i][0]-t,bin=dt< -half?0:dt>half?2:1;
      count[bin]++;sum[bin]+=rows[i][1];
    }
    if(count[0]<3||count[1]<5||count[2]<3)return {t,count,depth:null};
    const baseline=(sum[0]/count[0]+sum[2]/count[2])*.5;
    return {t,count,baseline,depth:baseline-sum[1]/count[1]};
  }
  function predict(model,record,division=1){
    const {epoch,period,width}=model,{rows,origin}=record;
    const p=period/division,start=rows[0][0]+origin,end=rows[rows.length-1][0]+origin;
    const windows=[];
    if(!Number.isInteger(division)||division<1||division>10||!(p>1))throw Error('Invalid period.');
    for(let n=Math.ceil((start-epoch)/p);epoch+n*p<=end;n++){
      const t=epoch+n*p;
      windows.push({...measure(rows,t-origin,width),time:t,cycle:n});
    }
    return windows;
  }
  function check(model,record){
    // This descriptive rank is not a false-alarm probability. Adjacent
    // sample-centered windows overlap and the entire record shares noise.
    const trials=record.rows.map(([t])=>measure(record.rows,t,model.width).depth).filter(d=>d!==null);
    return predict(model,record).map(w=>({...w,total:trials.length,
      atLeastAsDeep:w.depth===null?null:trials.filter(d=>d>=w.depth).length}));
  }
  return {infer,measure,predict,check};
})();
