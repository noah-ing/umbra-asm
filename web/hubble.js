/* HST data from Lam & Lu, with a conditional fit in tools/fit_event.py.
   The two model images in the first panel are unresolved by Hubble. */
function Hubble(){
  const {rows,full,early}=bank.event;
  const visits=rows.filter(r=>r.band==='F814W');
  const canvas=$('history'),slider=$('visitRange');
  let active=false,index=2,mode=0,marks=[],pick=null;
  const date=row=>new Date(row.date+'T00:00:00Z').toLocaleDateString('en-GB',{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'});
  const mas=x=>x.toFixed(3)+' mas';
  const at=(r,k,i)=>k.origin[i]+k.motion[i]*r.years+r.parallax[i]+k.theta*r.shift[i];
  const err=(r,k)=>Math.hypot(...r.measured.map((x,i)=>x-at(r,k,i)));
  const flux=r=>Math.pow(10,.4*(full.baseline[r.band]-r.mag));
  const offset=r=>Math.hypot(...r.shift)*full.lens.theta;
  function tell(title,body,legend,stats){
    note('hstFinding',title);note('hstReport',body);note('hstLegend',legend);readout('hstData',stats);
  }
  function history(r){
    const {w,h,c,text,line,dot}=paper('history');
    const small=w<500,pad=small?14:24;
    const A=r.magnification,u=Math.sqrt(2*(A/Math.sqrt(A*A-1)-1));
    const positive=(u+Math.hypot(u,2))/2,negative=-1/positive;
    const centroid=u+u/(2+u*u);
    const mid=h*.27,scale=Math.min((mid-47), (w-2*pad-30)/(positive-negative));
    const lx=w*.5-u*scale*.5;
    const x=q=>lx+q*scale;
    const focus=x(centroid);
    // The diagram is rotated onto the source–lens axis of this visit.
    text('TWO IMAGES   /   MODEL',pad,21,dim,'left',10);
    text('θE  '+full.lens.theta.toFixed(2)+' mas',w-pad,21,dim,'right',10);
    line(pad,mid,w-pad,mid,'#304049',1,[3,6]);
    c.setLineDash([2,5]);dot(lx,mid,scale,'#697883',true);c.setLineDash([]);
    function star(x,y,v,color){
      const brightness=Math.max(.085,Math.sqrt(v/(1+v)));
      const d=(small?43:64)*(.35+.68*brightness);
      const shade=c.createRadialGradient(x,y,0,x,y,d);
      for(const [s,a] of [[0,1],[.035,.98],[.1,.58],[.24,.18],[.48,.048],[1,0]])shade.addColorStop(s,'rgba('+color+','+brightness*a+')');
      c.fillStyle=shade;c.fillRect(x-d,y-d,2*d,2*d);
      dot(x,y,.95+2.15*brightness,'#fff6df');
      if(brightness>.36){
        line(x-d*.47,y,x+d*.47,y,'#e1edff50',.75);
        line(x,y-d*.36,x,y+d*.36,'#e1edff4d',.75);
      }
    }
    // Separate trace ticks above and below the axis when objects overlap.
    const lo=x(negative),hi=x(positive);
    star(lo,mid,(A-1)/2,'176,213,255');star(hi,mid,(A+1)/2,'176,213,255');
    line(lx-4,mid-4,lx+4,mid+4,ink);line(lx+4,mid-4,lx-4,mid+4,ink);
    line(x(u),mid-7,x(u),mid-29,dim);
    text('Source',clamp(x(u),34,w-34),mid-39,dim,'center');
    line(focus,mid+7,focus,mid+32,warm);
    text('Centroid',clamp(focus,37,w-37),mid+44,warm,'center');
    text('B',lo,mid+22,cold,'center');text('A',hi,mid+22,cold,'center');
    const top=h*.54,bottom=h-33,left=pad+30,right=w-pad-10;
    line(pad,top-10,w-pad,top-10,'#313534');
    // Discrete visit numbers avoid suggesting observations in the long gaps.
    const X=i=>left+(right-left)*i/10;
    marks=visits.map((p,i)=>[X(i),0]);
    line(X(index),top+26,X(index),bottom,'#857561',1,[3,4]);
    const gap=(bottom-top)/2;
    for(let j=0;j<2;j++){
      const rowTop=top+j*gap+26,base=top+(j+1)*gap;
      const Y=n=>base-(base-rowTop)*n/(j?2:13);
      const color=j?warm:cold,fn=j?offset:flux;
      text(j?'CENTROID SHIFT   /   MODEL':'F814W FLUX   /   MEASURED',pad,rowTop-14,color,'left',10);
      text(j?mas(offset(r)):flux(r).toFixed(2)+'×',w-pad,rowTop-14,ink,'right',11);
      line(left,base,right,base,grid);
      text(j?'2 mas':'13×',left-10,rowTop,dim,'right',10);
      if(!j)line(left,Y(1),right,Y(1),'#6a6b68',1,[3,5]);
      visits.forEach((v,i)=>{
        const x=X(i),y=Y(fn(v));
        line(x,base,x,y,color+'8b',2);
        dot(x,y,i===index?4.5:2.9,color);
        if(i===index)dot(x,y,7.5,color,true);
        if(j)text(i+1,x,base+16,i===index?ink:dim,'center',10);
      });
    }
    pick=(x,y)=>y>top?closest(x,null):null;
    tell('Light fades before motion does',
      'On visit 1 the star was 12.31 times brighter than baseline. By visit 3 it was only 1.11 times as bright, yet the modeled displacement reached its largest sampled value.',
      'Hubble saw one unresolved point. A and B show the predicted images along a rotated axis. The cross marks the lens. The circle is the Einstein radius. Visits are equally spaced here, even across gaps of several years.',
      [['Einstein radius',mas(full.lens.theta)],['Formal error',mas(full.lens.thetaSE)]]);
  }
  function track(r){
    const {w,h,c,line,dot,text}=paper('history');
    const left=52,right=w-21,top=57,bottom=h-42;
    const scale=Math.min((right-left)/29,(bottom-top)/44);
    const X=v=>(left+right)/2+(-v-2)*scale,Y=v=>(top+bottom)/2-(v+3)*scale;
    text('NORTH  ↑',16,20,ink);text('EAST  ←',w-16,20,ink,'right');
    text('mas',16,h-17,dim);
    for(let x=-15;x<=10;x+=5){
      line(X(x),Y(19),X(x),Y(-25),grid);
      text(x,X(x),Y(-25)+16,dim,'center',10);
    }
    for(let y=-25;y<=15;y+=5){
      line(X(11),Y(y),X(-15),Y(y),grid);
      text(y,X(11)-9,Y(y),dim,'right',10);
    }
    function path(k,color,width){
      c.strokeStyle=color;c.lineWidth=width;c.beginPath();
      for(const p of visits)c.lineTo(X(at(p,k,0)),Y(at(p,k,1)));
      c.stroke();
    }
    c.setLineDash([5,5]);path(full.linear,'#d6c7a5',1.3);c.setLineDash([]);
    path(full.lens,warm,1.8);marks=[];
    for(const v of visits){
      for(const p of rows.filter(a=>a.date===v.date)){
        const x=X(p.measured[0]),y=Y(p.measured[1]);
        const sx=p.sigma[0]*scale,sy=p.sigma[1]*scale;
        const color=p.band==='F606W'?'#babbb7':cold;
        line(x-sx,y,x+sx,y,color);line(x,y-sy,x,y+sy,color);dot(x,y,2.4,color);
        if(p===v)marks.push([x,y]);
      }
    }
    const [x,y]=marks[index];
    dot(x,y,10,ink,true);
    const side=x>w/2?-1:1;
    line(x+side*10,y,x+side*27,y,ink);
    text(r.date.slice(0,4),x+side*33,y,ink,side===1?'left':'right');
    pick=closest;
    tell('Follow the background star',
      'The dashed fit includes motion and parallax. The orange fit adds a deflection from the lens. Each model was fitted to both coordinates and both filters.',
      'Equal scales in milliarcseconds, with east to the left. Cyan marks F814W and gray marks F606W. Whiskers show the reported errors. Lines connect the predictions only at observation dates.',
      [['Measured east',mas(r.measured[0])],['Measured north',mas(r.measured[1])],
       ['Residual without lens',mas(err(r,full.linear))],['Residual with lens',mas(err(r,full.lens))]]);
  }
  function forecast(r){
    const g=graph('history',[.25,11.75],[0,3.3],{top:65,base:canvas.clientHeight-46,left:40,xTicks:[1,2,3,4,5,6,7,8,9,10,11]});
    const {X,Y,text,line,c}=g;
    text('POSITION ERROR   /   mas',15,21,dim,'left',10);
    text('TRAINING',X(1),45,ink,'left',10);text('TEST',X(10),45,cold,'center',10);
    g.band(8.5,11.75,'#85bfde0f');g.band(index+.57,index+1.43,'#ffffff0e');
    const width=Math.min(17,.29*(X(2)-X(1)));
    const rms=(rows,k)=>Math.sqrt(rows.reduce((s,p)=>s+err(p,k)**2,0)/rows.length);
    marks=[];
    visits.forEach((v,i)=>{
      const data=rows.filter(p=>p.date===v.date);
      const x=X(i+1);marks.push([x,0]);
      for(const [offset,k,color] of [[-1,early.linear,'#b1b7b5'],[1,early.lens,warm]]){
        const y=Y(rms(data,k));
        c.fillStyle=color;c.fillRect(x+offset*(width*.5+1)-width/2,y,width,Y(0)-y);
      }
    });
    line(X(8.5),g.top,X(8.5),g.base,cold,1,[3,5]);
    text('VISIT',g.w-15,g.h-10,dim,'right',10);
    pick=x=>closest(x,null);
    const data=rows.filter(p=>p.date===r.date);
    tell('Test the last three visits',
      'Fitting only the first eight visits lowers later two-dimensional error by 20% when lensing is included. The north prediction improves. The east prediction gets worse.',
      'Each pair shows RMS positional error for one visit. Gray uses only motion and parallax. Orange adds lensing. The test reuses published event geometry and shared calibration, so this is a retrospective check.',
      [['This visit · without lens',mas(rms(data,early.linear))],['This visit · with lens',mas(rms(data,early.lens))],
       ['Test RMS · without lens',mas(early.linear.holdoutRMS)],['Test RMS · with lens',mas(early.lens.holdoutRMS)]]);
  }
  function closest(x,y){
    let best=Infinity,hit=null;
    marks.forEach(([a,b],i)=>{
      const d=Math.hypot(x-a,y===null?0:y-b);
      if(d<best){best=d;hit=i;}
    });
    return hit;
  }
  function draw(){
    if(!active)return;
    const r=visits[index];
    slider.value=index;
    $('back').disabled=index===0;$('forward').disabled=index===10;toggle('hstMode',mode);
    note('visit',date(r));note('visitId','Visit '+String(index+1).padStart(2,'0')+'  /  11');
    readout('visitData',[['Observed brightness',flux(r).toFixed(3)+'×'],['Model brightness',r.magnification.toFixed(3)+'×'],
      ['Model displacement',mas(offset(r))]]);
    [history,track,forecast][mode](r);
  }
  function set(i){index=clamp(i,0,10);draw();}
  $('back').onclick=()=>set(index-1);$('forward').onclick=()=>set(index+1);
  slider.oninput=()=>set(+slider.value);
  canvas.onclick=e=>{const i=pick(...pointer(e));if(i!==null)set(i);};
  canvas.onkeydown=e=>{
    if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();set(index+(e.key==='ArrowLeft'?-1:1));}
  };
  select('hstMode',i=>{mode=i;draw();});
  return {enter(){active=true;draw();},leave(){active=false;},resize:draw};
}
