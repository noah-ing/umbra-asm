/* A time-direction experiment on two-minute TESS photometry.
   Inputs are strictly increasing elapsed days and median-normalized flux.
   Neither absolute date nor the identity of the star enters the scan. */
const Pulse = (() => {
  const radius=12, minutes=2;
  const percent=x=>(x-1)*100;
  function extract(rows,i){
    const [t,flux]=rows[i],slots=new Array(radius*2+1).fill(null);
    // Both sides must have a sample. Reject time offsets >12 s from the grid.
    for(let j=Math.max(0,i-radius);j<=Math.min(rows.length-1,i+radius);j++){
      const dt=(rows[j][0]-t)*1440, k=Math.round(dt/minutes);
      if(Math.abs(k)<=radius&&Math.abs(dt-k*minutes)<=.2)slots[radius+k]=rows[j];
    }
    const pairs=[];
    for(let j=1;j<=radius;j++){
      const l=slots[radius-j],r=slots[radius+j];
      if(l&&r)pairs.push([j,percent(l[1]),percent(r[1])]);
      else if(j<=2)return null;
    }
    if(pairs.length<8)return null;
    return {i,t,peak:percent(flux),pairs,slots};
  }
  function create(bytes){
    const program=new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports;
    const scratch=new Float32Array(program.memory.buffer,0,57);
    function fit(event,fast=2,slow=10){
      scratch[0]=event.peak;scratch[1]=1;
      let p=2;
      for(const [k,left,right] of event.pairs){
        scratch[p++]=left;scratch[p++]=right;
        scratch[p++]=Math.exp(-k*minutes/fast);scratch[p++]=Math.exp(-k*minutes/slow);
      }
      program.pulse(event.pairs.length);
      const [a,b,y,x,f,r,total]=scratch.subarray(50);
      return {fast,slow,level:[y-a*x,y-b*x],scale:[a,b],gain:[f,r],total,
        score:Math.max(f,r),delta:f-r};
    }
    function scan(rows,fast=2,slow=10){
      const candidates=[];
      for(let i=1;i<rows.length-1;i++){
        const y=rows[i][1];
        if(y<=1||y<=rows[i-1][1]||y<=rows[i+1][1])continue;
        const e=extract(rows,i);
        if(e)candidates.push({...e,...fit(e,fast,slow)});
      }
      // Selection is blind to which arrow won. No template is favored.
      candidates.sort((a,b)=>b.score-a.score);
      const peaks=[];
      for(const e of candidates){
        if(e.score<=0)break;
        if(peaks.every(p=>Math.abs(p.t-e.t)*1440>48))peaks.push(e);
        if(peaks.length===5)break;
      }
      const vote=peaks.filter(e=>e.delta>0).length;
      return {peaks,vote,total:candidates.length,sum:peaks.reduce((s,e)=>s+e.delta,0)};
    }
    return {fit,scan};
  }
  function flip(rows){
    const end=rows.at(-1)[0];
    return rows.slice().reverse().map(([t,...v])=>[end-t,...v]);
  }
  return {create,extract,flip};
})();
