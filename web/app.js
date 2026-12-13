/* UMBRA / common display and instrument routing */
'use strict';
const $ = id => document.getElementById(id);
const clamp = (v,lo=0,hi=1) => Math.max(lo,Math.min(hi,v));
const mono = 'SFMono-Regular,Consolas,"Liberation Mono",monospace';
const ink='#efece1', cold='#9edce8', warm='#ff8552', dim='#abb0ad', grid='#24292a';
const decode = key => Uint8Array.from(atob(bank[key]),x=>x.charCodeAt(0));
const note = (id,value) => { $(id).textContent=value; };
const number = n => n.toLocaleString('en-US');
const sign = (x,d=2) => (x>0?'+':'')+x.toFixed(d).replace('-','−');
const motion = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
function readout(id,items){
  const list=$(id);
  list.replaceChildren();
  for(const [key,value] of items){
    const group=document.createElement('div');
    const dt=document.createElement('dt'),dd=document.createElement('dd');
    dt.textContent=key;dd.textContent=value;
    group.append(dt,dd);list.append(group);
  }
}
function toggle(id,index){
  Array.from($(id).children).forEach((b,i)=>b.setAttribute('aria-pressed',i===index));
}
function select(id,fn){
  Array.from($(id).children).forEach((b,i)=>b.onclick=()=>fn(i));
}
function download(blob,name){
  if(!blob)return;
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
function paper(id){
  const el=$(id),{width:w,height:h}=el.getBoundingClientRect();
  const dpi=Math.min(devicePixelRatio||1,3);
  const cw=Math.round(w*dpi),ch=Math.round(h*dpi);
  if(el.width!==cw||el.height!==ch){ el.width=cw;el.height=ch; }
  const c=el.getContext('2d');
  c.setTransform(dpi,0,0,dpi,0,0);c.clearRect(0,0,w,h);
  c.font='11px '+mono;c.lineJoin='round';c.lineCap='round';
  function text(s,x,y,color=dim,align='left',size=11){
    c.font=size+'px '+mono;c.fillStyle=color;c.textAlign=align;c.textBaseline='middle';c.fillText(s,x,y);
  }
  function line(x,y,X,Y,color=grid,width=1,dash=[]){
    c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.strokeStyle=color;c.lineWidth=width;
    c.setLineDash(dash);c.stroke();c.setLineDash([]);
  }
  function dot(x,y,r,color,outline=false){
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);
    if(outline){c.strokeStyle=color;c.lineWidth=1;c.stroke();}
    else{c.fillStyle=color;c.fill();}
  }
  return {w,h,c,text,line,dot};
}
function pointer(e){
  const box=e.currentTarget.getBoundingClientRect();
  return [e.clientX-box.left,e.clientY-box.top];
}
function worker(code){
  const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
  try{return new Worker(url);}finally{URL.revokeObjectURL(url);}
}
function reportError(error){
  $('failure').hidden=false;
  note('failure',error.message||'Unable to initialize this view. Check that WebAssembly is enabled.');
}
function boot(){
  const optics=new WebAssembly.Module(decode('optics'));
  const panels={camera:()=>Camera(optics),sky:()=>Sky(optics),kepler:Kepler,hubble:Hubble,prediction:Recovery,tess:Tess,nine:Challenge,trace:Trace,binary:Binary,timing:Timing,delay:Delay};
  const instruments={},ids=['camera','sky','kepler','hubble','tess'],names=['Camera','Star atlas','Kepler','Hubble','TESS'];
  let active;
  const nav=document.querySelectorAll('nav a');
  function route(){
    const hash=location.hash.slice(1);
    const key=['nine','trace','binary','timing','delay'].includes(hash)?hash:['prediction','reveal'].includes(hash)?'prediction':hash.startsWith('sky-')?'sky':ids.includes(hash)?hash:
      ['kepler-10','hat-p-7','kepler-90i','outliers','open','eclipse'].includes(hash)?'kepler':'camera';
    if(active&&active!==key) instruments[active].leave?.();
    const section=['nine','trace','binary','timing','delay'].includes(key)?'tess':key==='prediction'?'kepler':key;
    $('caseLink').hidden=section==='kepler';
    for(const id of Object.keys(panels)) $(id).hidden=id!==key;
    for(const link of nav){
      if(link.dataset.view===section)link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
    const n=(ids.indexOf(section)+1)%ids.length;
    $('next').href='#'+ids[n];note('next',names[n]+' →');
    if(!instruments[key])instruments[key]=panels[key]();
    active=key;instruments[key].enter(hash);
    window.scrollTo(0,0);
  }
  addEventListener('hashchange',()=>{try{route();}catch(e){reportError(e);}});
  let frame;
  addEventListener('resize',()=>{
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(()=>instruments[active]?.resize?.());
  });
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)instruments[active]?.suspend?.();
  });
  addEventListener('load',()=>window.scrollTo(0,0),{once:true});
  route();
}
