/* Two Predictions / 1080 × 1920. Run from the repository root.
   Send raw RGBA frames to FFmpeg, or pass a time in seconds to inspect a PNG.
   Photometry is drawn directly from the reduced observations. */
const {createCanvas,ImageData}=require('@napi-rs/canvas');
const fs=require('node:fs');
const {compileFunction}=require('node:vm');
const {once}=require('node:events');
const {reduceLight,Clock,Lens}=compileFunction(
  ['lens','clock','transit','forest','reduction'].map(f=>fs.readFileSync('web/'+f+'.js','utf8')).join('\n')+
  '\nreturn {reduceLight,Clock,Lens};')();
const {PI,cos,sin,hypot}=Math;
const FPS=24,W=1080,H=1920;
const canvas=createCanvas(W,H),c=canvas.getContext('2d');
const gold='#ff8848',warm='#ffc28d',white='#f2efe5',ice='#a7d6e3',dim='#adbbb9',gray='#364047';
const mono='DejaVu Sans Mono',face='Liberation Sans';
function open(key){
  const path='data/kepler-10'+key;
  const rows=fs.readFileSync(path+'.csv','utf8').trim().split('\n').slice(1).map(s=>s.split(',').map(Number));
  const info=JSON.parse(fs.readFileSync(path+'.json','utf8'));
  return {rows,origin:info.time_origin_bkjd,span:info.span_days};
}
const q1=open(''),q6=open('-q6');
const [a,b]=reduceLight({pair:[q1.rows,q6.rows],transit:fs.readFileSync('build/transit.wasm'),forest:fs.readFileSync('build/forest.wasm')});
const clock=Clock.infer({...a,origin:q1.origin},{...b,origin:q6.origin});
const q2=open('-q2'),test=Clock.check(clock,q2);
const chain=[q1,q6].flatMap(r=>Clock.predict(clock,r));
const KIC=Lens.basis(285.679391,50.2413);
const stars=JSON.parse(fs.readFileSync('data/stars.json','utf8')).map(([,a,d,m,bv])=>({
  ...KIC(Lens.direction(a,d)),m,bv
})).filter(s=>s.beta<1.18);
const sun=createCanvas(3072,3072),solar=sun.getContext('2d');
const radius=1360;
function loadDisk(){
  const data=fs.readFileSync('build/sun.ppm');
  const start=data.indexOf(Buffer.from('\n255\n'))+5;
  if(start<5||data.length-start!==3072*3072*3)throw Error('Expected 3072px P6 stellar disk');
  const rgba=new Uint8ClampedArray(3072*3072*4);
  for(let p=0,i=start;i<data.length;){
    rgba[p++]=data[i++];rgba[p++]=data[i++];rgba[p++]=data[i++];rgba[p++]=255;
  }
  solar.putImageData(new ImageData(rgba,3072,3072),0,0);
}
const clamp=x=>Math.max(0,Math.min(x,1));
const fade=(t,a,b)=>{const f=clamp((t-a)/(b-a));return f*f*(3-2*f);};
function opacity(a,fn){c.save();c.globalAlpha*=clamp(a);fn();c.restore();}
function rect(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h);}
function line(x,y,X,Y,color=gray,l=2,dash=[]){
  c.lineWidth=l;c.strokeStyle=color;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);
  c.setLineDash(dash);c.stroke();c.setLineDash([]);
}
function circle(x,y,r,color,edge=0){
  c.beginPath();c.arc(x,y,r,0,PI*2);
  if(edge){c.lineWidth=edge;c.strokeStyle=color;c.stroke();}else{c.fillStyle=color;c.fill();}
}
function glow(x,y,r,rgb,max){
  const g=c.createRadialGradient(x,y,0,x,y,r);
  for(const [s,v] of [[0,1],[.06,.67],[.2,.24],[.6,.045],[1,0]])g.addColorStop(s,'rgba('+rgb+','+v*max+')');
  c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
}
function type(str,x,y,size,color=white,{align='left',font=face,weight='normal',space=0,max=940}={}){
  c.letterSpacing=space+'px';c.font=weight+' '+size+'px "'+font+'"';c.textBaseline='alphabetic';
  c.textAlign=align;c.fillStyle=color;
  const width=c.measureText(str).width;
  if(width>max+1)throw Error('Line too long ('+width.toFixed(0)+'): '+str);
  c.fillText(str,x,y);
}
function code(str,x,y,color=dim,size=30,align='left'){
  type(str,x,y,size,color,{align,font:mono,space:.65});
}
function title(lines,y=335,size=111){
  for(const [i,s] of lines.entries())type(s,69,y+i*size*.99,size,white,{weight:'bold',space:-size*.053});
}
function body(lines,y=1500,size=47){
  for(const [i,s] of lines.entries())type(s,73,y+i*size*1.3,size,'#d8dcd6',{space:-size*.018});
}
function large(s,x,y,size=156,color=gold){
  type(s,x,y,size,color,{weight:'bold',space:-size*.06});
}
function sky(t,power=1){
  rect(0,0,W,H,'#080b0f');
  const ox=546,oy=900,scale=830+4*t;
  opacity(power,()=>{
    for(const s of stars){
      const x=ox+s.x*Math.tan(s.beta)*scale,y=oy+s.y*Math.tan(s.beta)*scale;
      if(x<0||x>W||y<0||y>H)continue;
      const r=Math.min(6,Math.max(.85,3*Math.pow(2,-.41*(s.m-1))));
      const color=s.bv>1?'255,187,124':'176,219,255';
      if(s.m<3.8)glow(x,y,19*r,color,.47);
      circle(x,y,r,'rgba('+color+','+Math.min(1,.18+r*.32)+')');
    }
  });
}
function core(x,y,r){
  circle(x,y,r-1,'#000');
  c.save();c.globalCompositeOperation='lighter';
  const size=r*3072/radius;
  c.drawImage(sun,x-size/2,y-size/2,size,size);
  c.restore();
}
function planet(x,y,r){
  circle(x,y,r+1,'#733e24');circle(x,y,r,'#050505');
}
function logo(x,y){
  c.save();c.translate(x,y);c.rotate(-.42);
  circle(0,0,29,gold,5);c.strokeStyle=gold;c.lineWidth=4.1;
  c.beginPath();c.ellipse(0,0,49,9,0,0,2*PI);c.stroke();
  c.restore();type('UMBRA',x+62,y+16,49,white,{weight:'bold',space:-2.5});
}
function head(section){
  logo(112,139);
  code(section,1006,150,ice,29,'right');
  line(72,205,1008,205);
}
function footer(t,txt){
  line(72,1714,1008,1714);
  code(txt,72,1773,dim,28);
  for(let i=0;i<5;i++){
    const on=t>=[7,14,16,34,38][i];
    circle(849+36*i,1762,9,on?gold:'#435055',on?0:2.3);
  }
}
function label(s,y,detail){
  code(s,72,y,ice,28);
  if(detail)code(detail,1008,y,dim,28,'right');
}
function timePlot(record,y,span,t,at,events){
  const {rows}=record,left=81,right=997;
  const X=x=>left+(right-left)*x/record.span,Y=f=>y+span*(.29-(f-1)*1000);
  for(let j=0;j<=10;j++){
    const x=left+(right-left)*j/10;
    line(x,y,x,y+span,'#232d32',1.5);
  }
  for(let i=0;i<=6;i++)line(left,y+span*i/6,right,y+span*i/6,'#263033',1.5);
  const extent=fade(t,at,at+1.6);
  c.save();c.beginPath();c.rect(left-4,y,(right-left+8)*extent,span);c.clip();
  for(const [x,v] of rows)circle(X(x),Y(v),record===q1?3.35:2.65,'#b0e8f1a8');
  c.restore();
  if(extent<1)line(left+extent*(right-left),y,left+extent*(right-left),y+span,ice,2.2);
  for(const [event,strike] of events){
    const x=X(event.t),f=fade(t,strike-.16,strike+.11);
    if(!f)continue;
    opacity(f,()=>{
      line(x,y+14,x,y+span-5,gold,2.6,[7,8]);
      const p=1-fade(t,strike,strike+.91);
      const sy=Y(event.baseline-event.depth);
      glow(x,sy,96+86*p,'255,113,42',.48+.52*p);
      circle(x,sy,10,gold);circle(x,sy,24+56*(1-p),'rgba(255,131,63,'+p+')',2.5);
    });
  }
  code('0',left,y+span+48);code(record.span.toFixed(1)+' DAYS',right,y+span+48,dim,29,'right');
}
function sample(record,event,x,y,w,h,f=1){
  const X=dt=>x+(dt+8)*w/16,Y=v=>y+(.32-v*1000)*h;
  for(const i of [-6,-3,0,3,6])line(X(i),y,X(i),y+h,'#283336',1.5);
  line(x,Y(0),x+w,Y(0),'#4a5e62');
  rect(X(-2.5),y,X(2.5)-X(-2.5),h,'#ff792718');
  line(X(0),y,X(0),y+h,'#e88c4cb5',1.6,[7,10]);
  c.save();c.beginPath();c.rect(x,y,w*clamp(f),h);c.clip();
  let prev;
  for(const [time,v] of record.rows){
    const dt=(time-event.t)*24;
    if(Math.abs(dt)>7.5)continue;
    const a=X(dt),b=Y(v-event.baseline);
    if(prev&&dt-prev[2]<.7)line(prev[0],prev[1],a,b,'#a6c7d28a',2.5);
    circle(a,b,w>610?7:5.6,Math.abs(dt)<=2.5?gold:ice);
    prev=[a,b,dt];
  }
  if(f>.95)line(X(-2.5),Y(-event.depth),X(2.5),Y(-event.depth),gold,4);
  c.restore();
}
function enter(t,start,fn,span=.56){
  const u=fade(t,start,start+span);
  c.save();c.globalAlpha*=u;c.translate(0,(1-u)*28);fn();c.restore();
}
function intro(t){
  sky(t,.86);head('KIC 11904151');
  const r=1560+t*23,x=91-t*18,y=2570+t*9;
  core(x,y,r);
  const px=222+t*98,py=1370+t*31;
  planet(px,py,r*.019);
  enter(t,.22,()=>{
    code('KEPLER-10    /    2009–2010',73,360,gold,32);
    title(['Two','predictions'],562,177);
  });
  enter(t,1.24,()=>body(['An experiment in assembly'],874,51));
  code('STELLAR ILLUSTRATION',73,1770,'#291007',27);
}
function first(t){
  sky(t,.18);head('01   /   KEPLER Q1');
  title(['One dip','stood out.'],370,134);
  label('33 DAYS OF STARLIGHT',644,'1,432 READINGS');
  timePlot(q1,689,299,t,5.14,[[chain[0],7]]);
  enter(t,7.1,()=>{
    label('DAY 7.17',1146,'FIVE-HOUR WINDOW');
    sample(q1,chain[0],74,1187,932,224,fade(t,7.14,8.55));
  });
  enter(t,6,()=>body(['We masked a 20-hour rhythm.','A model called an isolation forest','ranked this dip first.'],1514,49));
  footer(t,'NASA KEPLER   /   2009');
}
function second(t){
  sky(t,.21);head('02   /   KEPLER Q6');
  title(['A year later,','two more.'],367,127);
  label('90 DAYS OF STARLIGHT',644,'3,805 READINGS');
  timePlot(q6,689,304,t,12,[[chain[1],14],[chain[2],16]]);
  enter(t,14,()=>sample(q6,chain[1],74,1140,437,244,fade(t,14,14.9)));
  enter(t,16,()=>sample(q6,chain[2],566,1140,437,244,fade(t,16,16.9)));
  enter(t,13.1,()=>body(['The two highest-ranked dips','in the later record fell','45.26 days apart.'],1514,49));
  footer(t,'NASA KEPLER   /   2010');
}
function orbit(t){
  sky(t,.95);head('03   /   TIMING');
  title(['Ten orbits fit.'],390,122);
  body(['If those two dips were consecutive,','ten orbits span all three events.'],506,49);
  const a=t-19,cx=540,cy=944,r=451,q=65;
  c.save();c.translate(cx,cy);c.rotate(-.21);
  c.lineWidth=2.3;c.strokeStyle='#8b9ca7';c.beginPath();c.ellipse(0,0,r,q,0,0,2*PI);c.stroke();
  const angle=.1+a*.72;
  function orb(){
    const x=r*cos(angle),y=q*sin(angle),transit=sin(angle)>0&&hypot(x,y)<158;
    circle(x,y,13,transit?'#0b0b0c':white);
  }
  if(sin(angle)<0)orb();
  glow(0,0,437,'255,123,40',.55);core(0,0,158);
  if(sin(angle)>=0)orb();c.restore();
  enter(t,19.5,()=>label('452.891 DAYS',1340,'10 ORBITS'));
  enter(t,20.8,()=>{
    large(clock.period.toFixed(3),66,1548,189);
    type('days',640,1548,91,white,{space:-3});
    code('INFERRED ORBITAL PERIOD',73,1630);
  });
  footer(t,'ORBITAL ILLUSTRATION');
}
function reveal(t){
  sky(t,.14);head('04   /   KEPLER Q2');
  if(t<32.3){
    title(['Two dates,','on record.'],360,128);
    body(['We put two predictions on GitHub','before checking the brightness','in the second quarter.'],622,47);
  }else if(t<37.92){
    title(['Open the','held-out data.'],357,116);
    body(['Each prediction gets a fixed','five-hour window.'],617,49);
  }else{
    title(['The star','dimmed twice.'],357,111);
    body(['The drops are measured in','parts per million of starlight.'],608,48);
  }
  for(let i=0;i<2;i++){
    const y=856+i*446,evt=test[i],when=i?38:34;
    enter(t,26.06+i*1.15,()=>{
      code('0'+(i+1)+'   /   BKJD '+evt.time.toFixed(6),72,y,ice,31);
      const f=fade(t,when-.68,when+.68);
      sample(q2,evt,75,y+48,930,278,f);
      if(t<when-.7)code('PREDICTED',540,y+265,dim,29,'center');
      if(t>when-.2)enter(t,when-.17,()=>{
        const x=540,yy=y+48+(.32+evt.depth*1000)*278;
        glow(x,yy,180,'255,108,38',.56*(1-fade(t,when+.1,when+1.35)));
        type(Math.round(evt.depth*1e6)+' ppm',1005,y,52,gold,{weight:'bold',align:'right',space:-2});
      },.4);
    });
  }
  footer(t,'GIT   /   31b53d0');
}
function end(t){
  sky(t,.83);head('05   /   RECOVERY');
  title(['Kepler-10 c'],363,147);
  body(['A known planet, recovered','from archival starlight.'],489,52);
  const r=389+(t-42)*4;
  glow(540,1100,756,'255,146,55',.65);
  core(540,1100,r);
  planet(191+(t-42)*118,1040,r*.019);
  code('NASA KEPLER   /   STELLAR ILLUSTRATION',540,1625,dim,27,'center');
  line(72,1714,1008,1714);
  type('github.com/noah-ing/umbra-asm',540,1800,48,white,{font:mono,align:'center',space:-1.6});
}
function draw(t){
  const cuts=[0,5,12,19,26,42,48],i=cuts.findIndex(x=>x>t)-1;
  c.letterSpacing='0px';c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;
  c.globalCompositeOperation='source-over';c.imageSmoothingEnabled=true;
  const black=1-fade(t,cuts[i],cuts[i]+(i ? .21 : .5))*fade(cuts[i+1]-t,0,i===5 ? .64 : .21);
  [intro,first,second,orbit,reveal,end][i](t);
  if(black)rect(0,0,W,H,'rgba(4,6,8,'+black+')');
}
async function main(){
  loadDisk();
  if(process.argv[2]){
    for(const time of process.argv.slice(2)){
      const t=Number(time);
      if(!(t>=0&&t<48))throw Error('Expected a time from 0 to just under 48 seconds');
      draw(t);fs.writeFileSync('build/replay-'+t+'.png',canvas.toBuffer('image/png'));
    }
    return;
  }
  for(let n=0;n<FPS*48;n++){
    draw(n/FPS);
    if(!process.stdout.write(canvas.data()))await once(process.stdout,'drain');
    if(n%120===0)console.error(n+'/'+FPS*48);
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
