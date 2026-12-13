/* Geometry is computed in src/optics.s. The window divides the detector into
   horizontal strips and sends each to a private copy of the lifted program. */
function stripe(k,options,w,h,start,end){
  const extra=4*w*end-k.memory.buffer.byteLength;
  if(extra>0)k.memory.grow(Math.ceil(extra/65536));
  const [t,el,roll,zoom,x,y,layer]=options;
  k.setup(t,el,roll,zoom);
  k.probe_panx.value=x;k.probe_pany.value=y;k.probe_layer.value=layer;
  k.render(w,h,start,end);
  return new Uint8ClampedArray(k.memory.buffer,4*w*start,4*w*(end-start)).slice();
}
function renderWorker(){
  let k;
  onmessage=({data:d})=>{
    if(d.module){k=new WebAssembly.Instance(d.module).exports;return;}
    const data=stripe(k,d.options,d.w,d.h,d.start,d.end);
    postMessage({id:d.id,start:d.start,data},[data.buffer]);
  };
}
// The master and the browser read the very same camera keys from cinema.py.
function flyby(time){
  const keys=bank.camera;
  const i=keys.findIndex((row,j)=>j&&row[0]>=time)-1;
  const a=keys[i],b=keys[i+1],p=keys[Math.max(i-1,0)],q=keys[Math.min(i+2,keys.length-1)];
  const span=b[0]-a[0],f=(time-a[0])/span;
  const settings=[time*.78+1.6];
  for(let j=1;j<=5;j++){
    const m=i?(b[j]-p[j])/(b[0]-p[0]):0,n=b[0]<48?(q[j]-a[j])/(q[0]-a[0]):0;
    settings.push(a[j]+(b[j]-a[j])*f*f*(3-2*f)+span*f*(1-f)*((1-f)*m-f*n));
  }
  return [...settings.map(x=>+x.toFixed(7)),0];
}
function Camera(module){
  const k=new WebAssembly.Instance(module).exports, controls=[$('el'),$('roll'),$('zoom')];
  const field=$('field'),plate=$('plate'),ctx=field.getContext('2d',{alpha:false});
  const pool=[];
  let active=false,playing=false,film=false,frame,detail,then=0,time=0,elapsed=0,layer=0;
  let probe=[.631,.331],pinned=false,job=0,busy=false,pending=0,remaining=0,target;
  let ratio=1.6,frameOpts,stamp,filmFrame,displayed=null,renderWidth=512;
  const track=new Audio();track.preload='none';track.src=bank.sound;
  let silent=false;
  const bells=[179848,658749,1137733,1616473,2095591].map(n=>n/48000);
  const tune=()=>film?flyby(elapsed):[time,...controls.map(e=>+e.value),0,0,layer];
  const content=[
    'Light from a rotating disk, sampled at the time it left the gas. Tap Five Transits for a 48-second flight with sound.',
    'The blue side shifts light to higher frequencies. Red marks lower frequencies. Select a ray to read its first emission.',
    'Only the first crossing of the disk plane can light a pixel here. Some photons miss the luminous gas entirely.',
    'Only later crossings of the plane contribute. Brightness is doubled to reveal the thin images wrapped around the shadow.'
  ];
  function fallback(){
    for(const w of pool)w.terminate();
    pool.length=0;job++;busy=false;pending=0;
    if(active)refresh();
  }
  try{
    const code=stripe.toString()+';('+renderWorker.toString()+')()';
    for(let i=0;i<Math.min(7,navigator.hardwareConcurrency||3);i++){
      const w=worker(code);pool.push(w);w.onmessage=e=>accept(e.data);
      w.onerror=()=>{if(pool.length)fallback();};w.postMessage({module});
    }
  }catch{fallback();}
  function accept({id,start,data}){
    if(id!==job)return;
    target.data.set(data,start*target.width*4);
    if(--remaining)return;
    busy=false;
    const {width:w,height:h}=target;
    if(active && film===filmFrame && (!pending||w<=720)){
      if(field.width!==w||field.height!==h){field.width=w;field.height=h;}
      ctx.putImageData(target,0,0);$('wait').hidden=true;
      displayed=frameOpts;
      note('format',w+' × '+h);note('stamp','T+ '+stamp.toFixed(2).padStart(5,'0')+' s');
      if(film){
        const n=bells.filter(t=>stamp>=t).length;
        note('filmClock',stamp.toFixed(1)+' / 48 s');
        note('bell','Bells  '+n+' / 5');$('scrub').value=stamp;
        if(!playing||pinned||Math.round(stamp*10)%3===0) inspect(displayed);
      }
      if(playing&&pool.length&&w===renderWidth){
        const dt=performance.now()-sent;
        if(dt>105&&renderWidth>320)renderWidth-=64;
        if(dt<31&&renderWidth<704)renderWidth+=64;
      }
    }
    if(pending){const next=pending;pending=0;request(next);}
  }
  let sent;
  function request(w){
    if(!active)return;
    if(busy){pending=w;return;}
    busy=true;
    const id=++job,h=Math.round(w/ratio);
    frameOpts=tune();filmFrame=film;stamp=film?elapsed:time;
    target=ctx.createImageData(w,h);sent=performance.now();
    remaining=pool.length||1;
    if(!pool.length){accept({id,start:0,data:stripe(k,frameOpts,w,h,0,h)});return;}
    pool.forEach((worker,i)=>worker.postMessage({id,w,h,options:frameOpts,
      start:Math.floor(i*h/pool.length),end:Math.floor((i+1)*h/pool.length)}));
  }
  function plateRatio(){
    // Integer CSS sizes would crop a row on some fractional-width displays.
    const {width,height}=plate.getBoundingClientRect();
    return height>0&&width>0 ? Math.round(width/height*100)/100 : 1.6;
  }
  function refresh(){
    clearTimeout(detail);
    if(!active)return;
    ratio=film?2:plateRatio();
    inspect(tune());request(pool.length?512:320);
    if(!playing)detail=setTimeout(()=>request(pool.length?1600:960),170);
  }
  function tick(now){
    if(!playing||!active)return;
    const dt=(now-then)/1000;then=now;
    if(film){
      if(!silent)elapsed=clamp(track.currentTime,0,48);
      else elapsed=Math.min(elapsed+dt,48);
      if(elapsed>=48){stopFilm();return;}
    }else time=(time+Math.min(.25,dt))%3600;
    if(!busy)request(pool.length?renderWidth:288);
    frame=requestAnimationFrame(tick);
  }
  function play(on){
    playing=on;clearTimeout(detail);cancelAnimationFrame(frame);
    note('play',on&&!film?'Pause':'Play');
    note('filmPlay',on?'Pause':elapsed>=48?'Replay':'Play');
    if(!on){track.pause();refresh();return;}
    if(film){
      if(elapsed>=48)elapsed=0;
      if(!silent){
        if(Math.abs(track.currentTime-elapsed)>.01)track.currentTime=elapsed;
        track.play().catch(e=>{
          if(e.name!=='AbortError'&&playing&&film)noSound();
        });
      }
    }
    then=performance.now();frame=requestAnimationFrame(tick);
  }
  function noSound(){
    silent=true;track.pause();note('filmSound','No audio');$('filmSound').disabled=true;
  }
  function stopFilm(){elapsed=48;play(false);}
  track.onended=()=>{if(film)stopFilm();};
  track.onerror=noSound;
  track.onwaiting=()=>{if(playing&&film)note('filmClock','Loading…');};
  function showFilm(value,run=false){
    playing=false;track.pause();cancelAnimationFrame(frame);clearTimeout(detail);
    film=value;pinned=false;displayed=null;elapsed=0;
    $('cameraBar').hidden=$('optical').hidden=value;
    $('filmBar').hidden=!value;$('near').hidden=value;
    plate.classList.toggle('cinema',value);
    if(value&&track.readyState)track.currentTime=0;
    ratio=value?2:plateRatio();
    play(run);if(run)refresh();
  }
  function readings(){
    for(const el of controls)note(el.id+'Val',el.id==='zoom'?
      Number(el.value).toFixed(2)+'×':el.value.replace('-','−')+'°');
  }
  function choose(x,y){
    pinned=true;probe=[clamp(x),clamp(y)];
    inspect(film&&displayed?displayed:tune());
  }
  function inspect(options){
    const [x,y]=probe,[t,el,roll,zoom,px,py]=options;
    const u=(x-.5)*2*ratio-px, v=1-y*2-py;
    k.setup(t,el,roll,zoom);k.probe_layer.value=0;k.pixel(u,v);
    const b=k.probe_b.value,end=k.probe_end.value,peak=k.probe_peak.value;
    const phi=k.probe_angle.value,hits=k.probe_hits.value;
    const color=[ink,warm,cold][end];
    note('end',['Step limit','Captured','Escaped'][end]);$('dot').style.color=color;
    note('coords',Math.round(x*100)+'%, '+Math.round(y*100)+'%');
    readout('rayData',[
      ['Impact parameter',b.toFixed(5)+' Rₛ'],
      ['Closest approach',peak?(1/peak).toFixed(3)+' Rₛ':'—'],
      ['Angle swept',(phi*180/Math.PI).toFixed(2)+'°'],
      ['Luminous crossings',hits],
      ['Emission radius',hits?k.probe_radius.value.toFixed(3)+' Rₛ':'—'],
      ['Frequency ratio',hits?k.probe_shift.value.toFixed(4)+'×':'—'],
      ['Travel time offset',hits?sign(k.probe_delay.value)+' Rₛ/c':'—']
    ]);
    $('reticle').style.left=x*100+'%';$('reticle').style.top=y*100+'%';
    $('reticle').toggleAttribute('hidden',!pinned);
    // Stop the actual assembly solver at each angular step.
    const path=[[-500,b]];
    k.probe_layer.value=4;
    try{
      for(let i=1;i<192;i++){
        k.probe_limit.value=i;k.pixel(u,v);
        if(k.probe_end.value)break;
        const a=i*Math.PI/32,r=1/k.probe_u.value;
        path.push([-r*Math.cos(a),r*Math.sin(a)]);
      }
    }finally{k.probe_limit.value=192;k.probe_layer.value=0;}
    if(end){
      const r=end===1?1:500;
      path.push([-r*Math.cos(phi),r*Math.sin(phi)]);
    }
    plot(path,b,color);
  }
  function plot(path,b,color){
    const c=$('chart').getContext('2d'),scale=151/Math.max(5.2,b+1);
    c.clearRect(0,0,640,380);
    c.save();c.translate(320,190);c.lineWidth=1;c.strokeStyle='#272b29';c.beginPath();
    for(let x=-320;x<=320;x+=40){c.moveTo(x,-190);c.lineTo(x,190);}
    for(let y=-160;y<=160;y+=40){c.moveTo(-320,y);c.lineTo(320,y);}
    c.stroke();
    for(const r of [1.5,1]){
      c.beginPath();c.arc(0,0,scale*r,0,Math.PI*2);
      c.strokeStyle=r===1?'#d8c4a5':'#9a805c';c.setLineDash(r===1?[]:[5,6]);
      if(r===1){c.fillStyle='#000';c.fill();}c.lineWidth=2;c.stroke();
    }
    c.strokeStyle=color;c.lineWidth=3;c.lineJoin='round';c.beginPath();
    for(const [x,y] of path)c.lineTo(x*scale,-y*scale);
    c.stroke();c.fillStyle=color;c.beginPath();c.moveTo(-236,-b*scale);
    c.lineTo(-251,-b*scale-7);c.lineTo(-251,-b*scale+7);c.fill();c.restore();
  }
  function chooseLayer(i){
    layer=i;toggle('layer',i);note('layerText',content[i]);refresh();
  }
  select('layer',chooseLayer);
  plate.onclick=e=>{
    const r=plate.getBoundingClientRect();
    choose((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height);
  };
  plate.onkeydown=e=>{
    const move={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
    if(move){e.preventDefault();const n=e.shiftKey?1:10;choose(probe[0]+move[0]*n/1600,probe[1]+move[1]*n*ratio/1600);}
  };
  for(const el of controls)el.oninput=()=>{readings();refresh();};
  $('play').onclick=$('filmPlay').onclick=()=>play(!playing);
  $('movie').onclick=()=>showFilm(true,true);
  $('leave').onclick=()=>showFilm(false);
  $('filmSound').onclick=()=>{track.muted=!track.muted;note('filmSound',track.muted?'Unmute':'Mute');};
  $('scrub').oninput=()=>{
    elapsed=+$('scrub').value;
    if(!silent)track.currentTime=elapsed;
    if(!playing)note('filmPlay',elapsed===48?'Replay':'Play');
    refresh();
  };
  $('reset').onclick=()=>{
    time=0;probe=[.631,.331];pinned=false;
    controls.forEach(el=>el.value=el.defaultValue);readings();layer=0;play(false);
    toggle('layer',0);note('layerText',content[0]);
  };
  $('near').onclick=()=>{
    if(+$('zoom').value>2.5){$('zoom').value=1;readings();refresh();}
    k.setup(...tune());k.pixel(1,0);
    const d=2.59835/k.probe_b.value;
    choose(.5+.92*d/(2*ratio),.5-Math.sqrt(1-.92**2)*d/2);
  };
  $('save').onclick=()=>{
    play(false);
    const button=$('save'),label=button.querySelector('span');button.disabled=true;
    const still=document.createElement('canvas'),w=2880,h=Math.round(w/ratio);
    still.width=w;still.height=h;
    const options=tune(),c=still.getContext('2d'),kernel=new WebAssembly.Instance(module).exports;
    function saveRows(y){
      const end=Math.min(h,y+24);
      c.putImageData(new ImageData(stripe(kernel,options,w,h,y,end),w,end-y),0,y);
      label.textContent=Math.round(end/h*100)+'%';
      if(end<h)return requestAnimationFrame(()=>saveRows(end));
      still.toBlob(blob=>{
        download(blob,'UMBRA-'+options[0].toFixed(2)+'.png');
        button.disabled=false;label.textContent='Save frame';
      });
    }
    requestAnimationFrame(()=>saveRows(0));
  };
  readings();chooseLayer(0);
  return {
    enter(hash){active=true;showFilm(hash==='film');},
    leave(){active=false;play(false);},
    suspend(){if(playing)play(false);},
    resize:refresh
  };
}
