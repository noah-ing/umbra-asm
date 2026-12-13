/* Snapshot only the scalar lanes the pulse kernel uses. Offsets are
   shared with tools/probe.py and tests/trace-native.s. */
function capturePulse(bytes,event){
  const cpu=new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports;
  const mem=cpu.memory.buffer;
  const f=new Float32Array(mem), u=new Uint32Array(mem);
  f[0]=event.peak;f[1]=1;
  let cursor=2;
  for(const [k,a,b] of event.pairs){
    f[cursor++]=a;f[cursor++]=b;
    f[cursor++]=Math.exp(-k*2/event.fast);
    f[cursor++]=Math.exp(-k*2/event.slow);
  }
  cpu.pulse(event.pairs.length);
  const steps=u[58]/8, result=Array.from(f.slice(50,57)), frames=[];
  if(steps!==42+33*event.pairs.length)throw Error('Unexpected instruction count');
  let pair=0;
  for(let n=0;n<steps;n++){
    const at=64+n*16,pc=u[at+15];
    if(pc===11)pair++;
    const bits=u.slice(at,at+15);
    const values=Array.from(f.slice(at,at+13)).concat(bits[13],bits[14]);
    frames.push({pc,bits,values,pair:pc>=11&&pc<=43?pair:0});
  }
  return {frames,result,mem};
}
