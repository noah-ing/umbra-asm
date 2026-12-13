/* UMBRA / isolation of unusual dimmings in the residual light curve.
   This module has no access to a target name, calendar date or ephemeris.
   Train on this record, then traverse the trees in src/forest.s. */
const Outliers = (() => {
  const features = 5, trees = 128, subsample = 128;
  function ordered(values){ return values.slice().sort((a,b)=>a-b); }
  function median(values) {
    const v=ordered(values), i=v.length>>1;
    return v.length&1 ? v[i] : (v[i-1]+v[i])/2;
  }
  const mean = values => values.reduce((sum,x)=>sum+x,0)/values.length;
  function residuals(rows,fit){
    return rows.filter(([t])=>{
      const cycle=(t-fit.epoch)/fit.period;
      return Math.abs(cycle-Math.round(cycle))*fit.period > fit.duration*.8;
    });
  }
  function describe(rows, fit) {
    // Mask the primary signal and its shoulders. Require flanking coverage
    // and at least five in-window measurements. Never fill a missing point.
    const samples=residuals(rows,fit), candidates=[];
    if(samples.length<48) return candidates;
    const times=samples.map(p=>p[0]);
    const dt=median(rows.slice(1).map((p,i)=>p[0]-rows[i][0]));
    const flux=samples.map(p=>p[1]);
    const level=median(flux), sigma=1.4826*median(flux.map(v=>Math.abs(v-level)));
    if(!(sigma>0)) return candidates;
    const y=flux.map(v=>(v-level)/sigma);
    const widths=[2.5, 5, 10].map(hours=>hours/24);
    for(const width of widths) {
      const half=width/2;
      if(width/dt<4) continue;
      let a=0,b=0,c=0,d=0;
      for(let i=0; i<times.length; i++) {
        const t=times[i];
        while(times[a]<t-3*half) a++;
        while(times[b]<t-half) b++;
        while(times[c]<=t+half) c++;
        while(times[d]<=t+3*half) d++;
        if(c-b<5 || Math.min(b-a,d-c)<3 || (c-b)*dt<.68*width) continue;
        const left=mean(y.slice(a,b)), right=mean(y.slice(c,d));
        const window=y.slice(b,c), center=mean(window);
        const reference=(left+right)/2, quartiles=ordered(window);
        const delta=reference-center;
        const vector=[
          delta,
          Math.min(left,right)-center,
          reference-quartiles[Math.floor(.75*(window.length-1))],
          reference-Math.max(mean(y.slice(b,i)),mean(y.slice(i,c))),
          -center
        ].map(Math.fround);
        if(!vector.every(Number.isFinite)) continue;
        candidates.push({t,width,count:c-b,depth:sigma*delta,vector});
      }
    }
    return candidates;
  }

  function train(candidates, memory, seed) {
    let state=seed>>>0 || 1;
    function draw(){
      state^=state<<13;state^=state>>>17;state^=state<<5;
      return (state>>>0)/4294967296;
    }
    const size=Math.min(subsample,candidates.length);
    const height=Math.ceil(Math.log2(size));
    // Exact finite harmonic sum for expected unsuccessful search length.
    const correction=[0,0];
    for(let n=2;n<=size;n++)correction.push(correction[n-1]+2/n);
    let cursor=6+trees;
    const capacity=8*(cursor+trees*(2*size-1)*2);
    const extra=capacity-memory.buffer.byteLength;
    if(extra>0)memory.grow(Math.ceil(extra/65536));
    const I=new Int32Array(memory.buffer), F=new Float32Array(memory.buffer);
    function branch(keys,depth){
      const node=cursor;
      cursor+=2;
      if(keys.length>1 && depth<height) {
        // Pick uniformly among the varying features in this node.
        let field=-1, threshold=0, k=0;
        for(let f=0;f<features;f++){
          let lo=Infinity,hi=-Infinity;
          for(const i of keys){
            const x=candidates[i].vector[f];
            if(x<lo)lo=x;
            if(x>hi)hi=x;
          }
          if(lo<hi && draw()*++k<1){
            field=f;
            threshold=Math.fround(hi-draw()*(hi-lo));
            if(threshold<=lo)threshold=hi;
          }
        }
        if(field>=0){
          I[2*node]=field; F[2*node+1]=threshold;
          const lower=[],upper=[];
          for(const i of keys) (candidates[i].vector[field]<threshold?lower:upper).push(i);
          branch(lower,depth+1);
          I[2*node+2]=branch(upper,depth+1);
          return node;
        }
      }
      I[2*node]=-1;
      F[2*node+1]=depth+correction[keys.length];
      return node;
    }
    const bag=candidates.map((_,i)=>i);
    for(let tree=0;tree<trees;tree++){
      // Partial Fisher–Yates, fresh random subsample without replacement.
      for(let i=0;i<size;i++){
        const j=i+Math.floor(draw()*(bag.length-i));
        [bag[i],bag[j]]=[bag[j],bag[i]];
      }
      I[12+2*tree]=branch(bag.slice(0,size),0);
    }
    return {F,normal:correction[size],slots:cursor};
  }
  function create(binary){
    const kernel=new WebAssembly.Instance(new WebAssembly.Module(binary)).exports;
    return function rank(rows,fit,seed=2026){
      const candidates=describe(rows,fit), total=candidates.length;
      if(total<32)return {total,peaks:[],trees};
      const {F,normal}=train(candidates,kernel.memory,seed);
      for(const item of candidates){
        for(let j=0;j<features;j++)F[2*j]=item.vector[j];
        kernel.forest(trees);
        item.score=Math.pow(2,-F[10]/(trees*normal));
      }
      candidates.sort((a,b)=>b.score-a.score);
      const peaks=[];
      for(const item of candidates){
        if(item.vector[1]<=0 || item.vector[3]<=0)continue;
        if(peaks.every(p=>Math.abs(item.t-p.t)>Math.max(item.width,p.width))){
          peaks.push(item);
          if(peaks.length===5)break;
        }
      }
      return {total,trees,peaks};
    };
  }
  return {create,train,describe,trees,residuals};
})();
