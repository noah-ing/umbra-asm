/* UMBRA / Two clocks. 40 seconds, 24 fps. Native stellar plate plus
   TESS measurements, assembled crossings and a separate x86-64 score.
   Run from repository root. Arguments in seconds produce stills for proofing. */
const {createCanvas,ImageData}=require('@napi-rs/canvas');
const {compileFunction}=require('node:vm'), fs=require('node:fs');
const {once}=require('node:events');
const read=p=>fs.readFileSync(p,'utf8');
const K=compileFunction(read('web/contact.js')+'\nreturn Contacts')();
const samples=read('data/aa-dor.csv').trim().split('\n').slice(1).map(l=>l.split(',').map(Number));
const r=K.measure(samples,K.crossing(fs.readFileSync('build/contact.wasm')));
const first=K.offset(r.primary,K.clocks.primary)/60;
const trial=[r.primary,r.secondary].map((events,i)=>K.offset(events,i?K.clocks.secondary:K.clocks.primary,2650));
const P=K.clocks.primary[1],A=first/(P*1440)*Math.PI*2;
const pi=Math.PI,{sin,cos}=Math,W=1080,H=1920;
const scene=createCanvas(W,H),g=scene.getContext('2d');
const cyan='#ace5f6',gold='#ff8848',ink='#fff3dd',muted='#a4b6c3',rail='#2d3b45',black='#060d15';
const unit=x=>Math.min(1,Math.max(0,x));
const ease=(t,a,b)=>{let x=unit((t-a)/(b-a));return x*x*(3-2*x)};
const signed=x=>(x>0?'+':'−')+Math.abs(x).toFixed(2);
function label(s,x,y,n,color=ink,mode='label',align='left'){
  const bold=mode==='bold',mono=mode==='label';
  g.font=(bold?'bold ':'')+n+'px "'+(mono?'DejaVu Sans Mono':'Liberation Sans')+'"';
  g.letterSpacing=(mono?.35:bold?-n*.057:-n*.018)+'px';g.textAlign=align;g.fillStyle=color;
  const w=g.measureText(s).width;
  if(w>970||(align==='left'&&x+w>1040)||(align==='right'&&x-w<36))throw Error(s+' / '+w);
  g.fillText(s,x,y);
}
function line(x,y,u,v,c=rail,w=2){g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.strokeStyle=c;g.lineWidth=w;g.stroke()}
function arc(x,y,r,a,b,color,w){g.beginPath();g.arc(x,y,r,a,b);g.strokeStyle=color;g.lineWidth=w;g.stroke()}
function dot(x,y,r,color){g.beginPath();g.arc(x,y,r,0,2*pi);g.fillStyle=color;g.fill()}
function haze(x,y,r,c){
  const f=g.createRadialGradient(x,y,0,x,y,r);
  f.addColorStop(0,c+'ee');f.addColorStop(.53,c+'52');f.addColorStop(.7,c+'18');f.addColorStop(1,c+'00');
  dot(x,y,r,f);
}
function fade(x,fn){g.save();g.globalAlpha*=unit(x);fn();g.restore()}
function head(s){
  g.save();g.translate(115,131);g.rotate(-.39);arc(0,0,28,0,2*pi,gold,4);
  g.beginPath();g.ellipse(0,0,46,9,0,0,2*pi);g.stroke();g.restore();
  label('UMBRA',177,148,48,ink,'bold');label(s,1005,143,28,cyan,'label','right');
  line(72,197,1008,197);
}
function foot(t,s){
  line(72,1715,1008,1715);line(72,1715,72+936*t/40,1715,gold,3);
  label(s,72,1777,27,muted);label('0'+(Math.floor(t/8)+1)+' / 05',1007,1777,27,cyan,'label','right');
}
function title(a,b,size=107){label(a,68,355,size,ink,'bold');label(b,68,355+size,size,ink,'bold')}
function caption(lines,top=1496){lines.forEach((s,i)=>label(s,72,top+63*i,47,'#dae2e6','body'))}

// The native plate encodes invented surface detail. Map the red-hot
// photographic palette to blue-white for this illustration of a hot star.
const plate=createCanvas(3072,3072);
function prepare(){
  const ppm=fs.readFileSync('build/sun.ppm'),start=ppm.indexOf(Buffer.from('\n255\n'))+5;
  if(ppm.length-start!==3*3072**2)throw Error('Check stellar plate dimensions');
  const rgb=new Uint8ClampedArray(4*3072**2);
  for(let i=start,j=0;i<ppm.length;i+=3,j+=4){
    const a=ppm[i],b=ppm[i+1],c=ppm[i+2];
    rgb[j]=b*.88+c*.45;rgb[j+1]=.48*a+.58*b;rgb[j+2]=a*.88+.22*b;rgb[j+3]=255;
  }
  plate.getContext('2d').putImageData(new ImageData(rgb,3072,3072),0,0);
}
const sky=createCanvas(W,H),ctx=sky.getContext('2d');
let state=425064757;
function rnd(){state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
ctx.fillStyle=black;ctx.fillRect(0,0,W,H);
for(let i=0;i<1630;i++){
  const x=W*rnd(),y=H*rnd(),r=.45+Math.pow(rnd(),16)*2.5;
  ctx.fillStyle='rgba(210,235,255,'+(.08+rnd()*.49)+')';ctx.beginPath();ctx.arc(x,y,r,0,2*pi);ctx.fill();
}
function star(x,y,r){
  haze(x,y,2.13*r,'#408fd0');dot(x,y,r-1,'#000');
  g.save();g.globalCompositeOperation='lighter';
  const d=r*3072/1360;g.drawImage(plate,x-d/2,y-d/2,d,d);g.restore();
}
function eclipse(t,start){
  const q=start?t/8:(t-32)/8;
  const r=(start?359+q*54:392-q*88),y=943;
  const p=(start?q-.46:q-.10)*.49;
  const dx=7.1*r*sin(p),dy=r*.093*cos(p);
  star(540-.14*dx,y-.14*dy,r);
  const x=540+.86*dx,v=y+.86*dy;
  arc(x,v,.536*r,0,2*pi,'#91c1e7',4);
  dot(x,v,.536*r,'#02050a');
}
function strike(t,at){return t<at?0:Math.exp(-4.9*(t-at))}
function scene1(t){
  head('AA DORADUS  /  TESS');
  title('114 minutes','early.',121);
  eclipse(t,true);
  caption(['One published equation puts','this eclipse nearly two hours','before the light actually dips.']);
  foot(t,'BINARY SYSTEM   /   ILLUSTRATION');
}
const stacked=samples.map(([t,v])=>[K.error(t,K.clocks.primary)/60,(v-1)*100]).filter(([x])=>x>-20&&x<142);
function scene2(t){
  head('01  /  THE LIGHT CURVE');title('Measure','both edges.');
  const X=v=>156+842*(v+20)/162,Y=v=>762-v*13.2;
  label('TESS  /  SECTOR 11',75,605,29,cyan);label('Δ FLUX  %',999,605,28,muted,'label','right');
  for(let y=0;y>=-40;y-=10){
    line(X(-20),Y(y),X(142),Y(y));label((''+y).replace('-','−'),131,Y(y)+10,25,muted,'label','right')
  }
  for(let x=0;x<=120;x+=30){line(X(x),650,X(x),1290);label(String(x),X(x),1342,27,muted,'label','center')}
  const v=ease(t,8.5,11.4),h=ease(t,11.3,12.9);
  for(let i=0;i<stacked.length*v;i++){
    const [x,y]=stacked[i];g.fillStyle='#a6dfff66';g.fillRect(X(x)-2.3,Y(y)-2.3,4.6,4.6);
  }
  line(X(0),650,X(0),1290,gold,3);haze(X(0),Y(0),108*strike(t,9)+2,gold);
  fade(h,()=>{
    line(X(first),650,X(first),1290,ink,3);
    const y=Y(-19);
    line(X(0),y,X(first),y,gold,3);
    for(const x of [X(0),X(first)])dot(x,y,7,gold);
    label(first.toFixed(2)+' min',X(first/2),y-36,77,gold,'bold','center');
    label('MEDIAN DELAY',X(first/2),y+59,27,muted,'label','center');
  });
  label('MINUTES FROM PRINTED PREDICTION',540,1405,27,muted,'label','center');
  caption(['A 260-byte assembly routine','finds 80 clean centers in the','82 primary eclipses.'],1495);
  foot(t,'MEASURED STARLIGHT  /  NASA TESS');
}
function scene3(t){
  head('02  /  THE TEST');title('Keep the period.','Shift the date.',107);
  const x=540,y=970,a=-pi/2;
  const u=ease(t,17.2,24);
  for(let j=0;j<120;j++){
    const p=a+pi*2*j/120,l=j%10===0?28:9;
    line(x+cos(p)*395,y+sin(p)*395,x+cos(p)*(395+l),y+sin(p)*(395+l),j%10===0?muted:rail,j%10===0?3:2);
  }
  arc(x,y,359,0,2*pi,rail,2);arc(x,y,315,0,2*pi,rail,2);
  const start=a+2*pi*(t-17)/8,end=start+(1-u)*A;
  if(end>start)arc(x,y,337,start,end,'#fc945c67',36);
  for(const [p,r,color,d] of [[start,359,gold,17],[end,315,cyan,17.1518333]]){
    const X=x+cos(p)*r,Y=y+sin(p)*r;
    line(x+cos(p)*269,y+sin(p)*269,X,Y,color,3);
    haze(X,Y,85+90*strike(t,d),color);dot(X,Y,14,ink);
  }
  label('+2,650',540,988,123,ink,'bold','center');label('DAYS',540,1067,35,gold,'label','center');
  caption(['Try the same change to both','reference dates. Leave every','decimal place untouched.']);
  foot(t,'TRIAL ALIGNMENT  /  ILLUSTRATION');
}
function scene4(t){
  head('03  /  BOTH ECLIPSES');title('The two clocks','line up.',106);
  for(const [j,k] of ['primary','secondary'].entries()){
    const y=660+j*423,X=x=>535+13*x;
    const Y=v=>y+46+(1.075-v)*(j?2250:515);
    label(j?'SECONDARY':'PRIMARY',73,y,29,cyan);
    label(signed(trial[j])+' s',1005,y,46,gold,'bold','right');
    for(let v=-30;v<=30;v+=15){
      line(X(v),y+43,X(v),y+283,rail);
      label((''+v).replace('-','−'),X(v),y+325,25,muted,'label','center')
    }
    line(82,y+280,997,y+280);line(X(0),y+29,X(0),y+280,gold,3);
    const v=ease(t,24.05+.61*j,25.75+.61*j);
    for(let i=0;i<folds[j].length*v;i++){
      const [x,f]=folds[j][i];g.fillStyle='#afe0ff88';g.fillRect(X(x)-2.4,Y(f)-2.4,4.8,4.8)
    }
  }
  caption(['Median offsets fall below one','second. TESS sampled every','two minutes.'],1504);
  foot(t,'MINUTES FROM TRIAL PREDICTION');
}
const folds=['primary','secondary'].map(k=>samples.map(([t,v])=>[K.error(t,K.clocks[k],2650)/60,v]).filter(([x])=>Math.abs(x)<33));
function scene5(t){
  head('04  /  AN OPEN QUESTION');title('A possible','starting date.',112);
  eclipse(t,false);
  caption(['Other dates fit closely, too.','The authors’ intended dates','remain unconfirmed.'],1487);
  foot(t,'GITHUB.COM/NOAH-ING/UMBRA-ASM');
}
function draw(t){
  const i=Math.floor(t/8);
  g.drawImage(sky,0,0);
  [scene1,scene2,scene3,scene4,scene5][i](t);
  const alpha=ease(t-i*8,0,.25)*ease((i+1)*8-t,0,i===4?.7:.21);
  fade(1-alpha,()=>{g.fillStyle=black;g.fillRect(0,0,W,H)});
}
async function main(){
  prepare();
  if(process.argv[2]){
    for(const t of process.argv.slice(2).map(Number)){
      if(!(t>=0&&t<40))throw Error('Select stills in [0,40) seconds');
      draw(t);fs.writeFileSync('build/proof-'+t+'.png',scene.toBuffer('image/png'));
    }
    return;
  }
  for(let i=0;i<960;i++){
    draw(i/24);
    if(!process.stdout.write(scene.data()))await once(process.stdout,'drain');
  }
}
main().catch(e=>{console.error(e);process.exitCode=1});
