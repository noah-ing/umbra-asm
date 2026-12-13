/* A shallow minimum between consecutive primary minima. Neither printed
   clock enters the lag. All input times use BJD minus 2,457,000 days. */
const Lag=(()=>{
  const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
  function triplets(data){
    const result=[], primary=new Map(data.primary.map(e=>[e.n,e]));
    for(const middle of data.secondary){
      const n=middle.n, start=primary.get(n), end=primary.get(n+1);
      if(!start||!end)continue;
      const halfway=(start.t+end.t)/2;
      result.push({start,middle,end,halfway,n,lag:86400*(middle.t-halfway)});
    }
    return result;
  }
  // Split at the largest observing break, before resampling. Keep each
  // side's size fixed. A block never moves from one side to the other.
  function strata(triples){
    let split=1;
    const dt=i=>triples[i].middle.t-triples[i-1].middle.t;
    for(let i=2;i<triples.length;i++)if(dt(i)>dt(split))split=i;
    return [triples.slice(0,split),triples.slice(split)].map(a=>a.map(e=>e.lag));
  }
  function kernel(bytes){
    const k=new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports;
    const ints=new Uint32Array(k.memory.buffer), real=new Float32Array(k.memory.buffer);
    return (strata,block,reps=8000,seed=425064757,observe)=>{
      const valid=(n,limit)=>Number.isInteger(n)&&n>0&&n<=limit;
      if(strata.length!==2||!valid(block,128)||!valid(reps,8000)||!valid(seed,0xffffffff)||
         strata.some(a=>!valid(a.length,128)||!a.every(Number.isFinite)))throw RangeError('Invalid block sample');
      ints.fill(0);
      ints.set([strata[0].length,strata[1].length,seed,block]);
      real[4]=ints[0]+ints[1];ints[5]=reps;
      strata.forEach((a,j)=>a.forEach((v,i)=>real[8+2*i+j]=v));
      if(observe)observe(new Uint8Array(k.memory.buffer,0,1056));
      k.blocks(reps);
      return Array.from({length:reps},(_,i)=>real[264+2*i]);
    };
  }
  function interval(means){
    const a=means.slice().sort((x,y)=>x-y);
    const q=p=>{
      const x=p*(a.length-1),i=Math.floor(x);
      return a[i]+(a[i+1]-a[i])*(x-i);
    };
    return [q(.025),q(.975)];
  }
  return {mean,triplets,strata,kernel,interval};
})();
