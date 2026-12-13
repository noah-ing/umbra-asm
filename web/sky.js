/* Catalog coordinates are fixed. Move a hypothetical Schwarzschild lens
   between a static observer and the sources, treated as points at infinity. */
function Sky(module){
  const {d2r,direction,basis}=Lens;
  const atlas=$('atlas'),dist=$('distance'),field=$('fov');
  const stars=bank.stars.map(([id,ra,dec,m,c,name])=>({
    id,ra,dec,m,c,name,vec:direction(ra,dec),symbol:'HIP '+id,
    rgb:c<.07?'175,207,255':c<.43?'219,234,255':c<.85?'255,245,217':c<1.3?'255,210,153':'255,165,112'
  }));
  // These four much fainter fields are fiducial markers, outside the V≤6 sample.
  const fields=bank.fields.map(([anchor,name,symbol,ra,dec])=>({
    anchor,name,symbol,ra,dec,vec:direction(ra,dec),m:1.6,rgb:'147,240,220'
  }));
  const byId=new Map(stars.map(star=>[star.id,star]));
  const index=stars.concat(fields),points=[...index].reverse();
  const strokes=Object.values(bank.lines).flat().flatMap(list=>{
    return list.slice(1).map((id,i)=>{
      const a=byId.get(list[i]).vec,b=byId.get(id).vec;
      // Normalize a chord into small steps along the great circle.
      const n=Math.max(2,Math.ceil(36*Math.hypot(...a.map((v,j)=>v-b[j]))));
      return Array.from({length:n+1},(_,k)=>{
        const v=a.map((x,j)=>x+(b[j]-x)*k/n),len=Math.hypot(...v);
        return v.map(x=>x/len);
      });
    });
  });
  const names=index.map(s=>s.name).filter(Boolean).sort();
  for(const name of names){
    const option=document.createElement('option');option.value=name;$('stars').append(option);
  }
  function norm(s){return s.normalize('NFD').replace(/[^a-z0-9]/gi,'').toLowerCase();}
  let star=byId.get(27989),ra=83,dec=-3,lens=true,figures=true,table=null;
  let positions=[],drag=null,request=0,active=false,transition=0;
  const cache=new Map();
  const discover=document.createElement('a');
  discover.className='ref';discover.style.display='block';$('starId').after(discover);
  function draw(){
    if(!active)return;
    const {c,w,h,line,text,dot}=paper('atlas');
    const cx=w/2,cy=h/2,f=cy/Math.tan(+field.value*d2r/2),r=+dist.value;
    if(!cache.has(r))cache.set(r,Lens.table(module,r));
    table=cache.get(r);
    const project=basis(ra,dec),ring=table.ring*f,shadow=table.shadow*f;
    const sky=project(star.vec),aligned=sky.beta<1e-7;
    const magnitude=q=>Math.atan(q)/d2r;
    const cap=Math.min(1.18,table.maximum);
    const visible=sky.beta<=cap;
    const small=w<500;
    const backdrop=c.createRadialGradient(cx,cy,0,cx,cy,Math.hypot(cx,cy));
    backdrop.addColorStop(0,'#14202a');backdrop.addColorStop(.43,'#0c131c');backdrop.addColorStop(1,'#030508');
    c.fillStyle=backdrop;c.fillRect(0,0,w,h);
    if(lens){
      dot(cx,cy,shadow,'#010204');
      dot(cx,cy,shadow,'#38434d',true);
      c.setLineDash([2,6]);dot(cx,cy,ring,'#847252',true);c.setLineDash([]);
    }
    function place(p,side=1){
      const dist=lens?side*table.map(p.beta*side):Math.tan(p.beta);
      return [cx+f*dist*p.x,cy+f*dist*p.y];
    }
    if(figures){
      for(const side of lens?[1,-1]:[1]){
        c.beginPath();c.lineWidth=.75;c.strokeStyle=side>0?'#5c8da16b':'#58829854';
        for(const arc of strokes){
          let last=null;
          for(const v of arc){
            const p=project(v);
            if(p.beta>cap||p.beta<.004){last=null;continue;}
            const [x,y]=place(p,side);
            if(last&&Math.hypot(x-last[0],y-last[1])<.095*h)c.lineTo(x,y);
            else c.moveTo(x,y);
            last=[x,y];
          }
        }
        c.stroke();
      }
    }
    positions=[];
    const images=[],labels=[];
    function glow(x,y,r,rgb,opacity){
      const g=c.createRadialGradient(x,y,0,x,y,r);
      for(const [a,b] of [[0,1],[.1,.54],[.3,.21],[.56,.061],[1,0]])g.addColorStop(a,'rgba('+rgb+','+opacity*b+')');
      c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
    }
    c.globalCompositeOperation='lighter';
    for(const s of points){
      const p=project(s.vec);
      if(p.beta>cap)continue;
      if(lens&&p.beta<1e-7){
        const rgb=s.rgb;
        c.beginPath();c.arc(cx,cy,ring,0,2*Math.PI);
        for(const [width,alpha] of [[30,.024],[14,.053],[7,.12],[3,.45],[1.3,1]]){
          c.lineWidth=width;c.strokeStyle='rgba('+rgb+','+alpha+')';c.stroke();
        }
        continue;
      }
      for(const side of lens?[1,-1]:[1]){
        const [x,y]=place(p,side);
        if(s===star)images.push({x,y,side});
        if(x<0||x>w||y<0||y>h)continue;
        // Make faint secondary images visible. Sizes are for navigation.
        const factor=side>0?1:clamp(1-p.beta*.8,.42,.94);
        const size=clamp(.5+2.2*Math.pow(2,-.59*(s.m+.5)),.52,3.5)*(small?.82:1);
        const radius=Math.max(.42,size*factor);
        const bright=clamp((7-s.m)*.22,.37,1)*factor;
        if(s.m<3||s===star)glow(x,y,(s===star?29:10*size)*factor,s.rgb,bright*.9);
        dot(x,y,radius,'rgba('+s.rgb+','+bright+')');
        if(radius>1.45)dot(x,y,radius*.6,'#fff');
        if(s.anchor){
          const d=5;
          for(const i of [-1,1])for(const j of [-1,1])line(x+i*d,y,x,y+j*d,'#7cedcb9c');
        }
        if(s!==star&&s.name&&s.m<(small?.45:1.3)&&side>0)labels.push([x,y,s.name]);
        positions.push({x,y,s});
      }
    }
    c.globalCompositeOperation='source-over';
    // Keep bright-star captions away from the two selected images.
    const used=images.map(({x,y})=>[x-96,y-32,x+96,y+32]);
    const sorted=labels.reverse();
    for(const [x,y,name] of sorted){
      const x1=x+8,x2=x1+7*name.length,y1=y-19,y2=y-4;
      if(y1<30||x2>w-9||y2>h-20||used.some(([a,b,d,e])=>d>x1&&e>y1&&a<x2&&b<y2))continue;
      text(name,x1,y-11,'#92a9b9','left',10);used.push([x1,y1,x2,y2]);
    }
    for(const {x,y,side} of images){
      if(x<0||x>w||y<0||y>h)continue;
      const color=side>0?warm:cold;
      dot(x,y,10,color,true);line(x-3,y-14,x+3,y-14,color);
      const label=lens?(side>0?'A':'B'):star.name||star.symbol;
      const dx=x>cx?-1:1,dy=y<cy?1:-1;
      const lx=clamp(x+dx*19,14,w-14),ly=clamp(y+dy*18,19,h-18);
      line(x+dx*7,y+dy*7,lx,ly,color);
      text(label,lx+dx*5,ly,color,dx===1?'left':'right',12);
    }
    if(aligned&&lens)text('ALIGNED',cx,cy,ink,'center',clamp(shadow/4,8,12));
    else if(!lens){
      line(cx-6,cy,cx+6,cy,dim);line(cx,cy-6,cx,cy+6,dim);
    }
    const edge=small?12:19,info=small?10:11;
    text('RA '+ra.toFixed(2)+'°',edge,edge+4,dim,'left',info);
    text('DEC '+sign(dec)+'°',w-edge,edge+4,dim,'right',info);
    text(lens?'LENS  /  '+r+' Rₛ':'CATALOG',edge,h-edge-4,ink,'left',info);
    text('N ↑   E ←',w-edge,h-edge-4,dim,'right',info);
    note('starName',star.name||star.symbol);note('starId',star.name?star.symbol:'');
    discover.hidden=!star.anchor;
    if(star.anchor){discover.href='#'+star.anchor;discover.textContent='Open the observations →';}
    note('radiusVal',r+' Rₛ');note('fovVal',field.value+'°');
    note('lens',lens?'Lens on':'Lens off');$('lens').setAttribute('aria-pressed',lens);
    note('figures',figures?'Lines on':'Lines off');$('figures').setAttribute('aria-pressed',figures);
    const entries=[['Right ascension',star.ra.toFixed(4)+'°'],['Declination',sign(star.dec,4)+'°']];
    if(!star.anchor)entries.push(['Visual magnitude',star.m.toFixed(2)],['Color index B−V',sign(star.c)]);
    entries.push(['Offset from axis',(sky.beta/d2r).toFixed(3)+'°']);readout('starData',entries);
    const title=aligned&&lens?'Einstein ring':!lens?'Without the black hole':'Two paths to the camera';
    note('pairHead',title);
    const count=images.filter(({x,y})=>x>0&&x<w&&y>0&&y<h).length;
    note('pairText',!visible?'The star is beyond the atlas projection. Align it to bring it back.':
      !lens?'The source appears at its catalog position. Switch the lens on to bend its light.':
      aligned?'At exact alignment, light arrives from every direction around the circle. Drag the field slightly to split the ring.':
      count<2?'One or both images are outside this field. Increase the field of view or align the star.':
      'A and B are images of the same source. The dashed circle marks where they meet at perfect alignment.');
    const readings=lens?[['Ring radius',magnitude(table.ring).toFixed(2)+'°'],['Shadow radius',magnitude(table.shadow).toFixed(2)+'°']]:[];
    if(visible&&lens&&!aligned)for(const [name,side] of [['A',1],['B',-1]]){
      readings.push([name+' · impact',table.impact(table.map(side*sky.beta)).toFixed(3)+' Rₛ']);
    }
    readout('pairData',readings);
  }
  function update(){cancelAnimationFrame(request);request=requestAnimationFrame(draw);}
  function aim(a,d){
    ra=(a%360+360)%360;dec=clamp(d,-90,90);update();
  }
  function stop(){cancelAnimationFrame(transition);}
  function focus(s){
    stop();star=s;note('found','');
    if(+field.value<58)field.value=64;
    aim(star.ra-6,star.dec>82?star.dec-7:star.dec+7);
  }
  function align(){
    stop();lens=true;
    const start=performance.now(),a=ra,d=dec,delta=(star.ra-a+540)%360-180;
    const wide=table?Math.ceil(2.5*Math.atan(table.ring)/d2r):70;
    field.value=Math.max(+field.value,wide);
    function step(now){
      let f=motion()?clamp((now-start)/1280):1;f=f*f*(3-2*f);
      aim(a+delta*f,d+(star.dec-d)*f);
      if(f<1)transition=requestAnimationFrame(step);
    }
    step(start);
  }
  function reset(){
    stop();lens=figures=true;star=byId.get(27989);dist.value=30;field.value=64;
    $('query').value='';note('found','');aim(83,-3);
  }
  $('align').onclick=align;$('skyReset').onclick=reset;
  $('lens').onclick=()=>{stop();lens=!lens;update();};
  $('figures').onclick=()=>{figures=!figures;update();};
  dist.oninput=field.oninput=()=>{stop();update();};
  $('findStar').onsubmit=e=>{
    e.preventDefault();
    const q=norm($('query').value),match=index.find(s=>q&&(norm(s.name)===q||norm(s.symbol)===q||String(s.id)===q));
    if(!match){note('found','No match. Try Sirius or HIP 32349.');return;}
    focus(match);$('query').value='';$('query').blur();
  };
  for(const s of [byId.get(32349),byId.get(91262),fields[0]]){
    const b=document.createElement('button');b.textContent=s.name;
    b.onclick=()=>focus(s);$('skyPresets').append(b);
  }
  atlas.onpointerdown=e=>{
    if(!e.isPrimary)return;
    stop();atlas.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,ra,dec,moved:false,id:e.pointerId};
  };
  atlas.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.moved&&Math.hypot(dx,dy)<4)return;
    drag.moved=true;
    const scale=+field.value/atlas.clientHeight;
    aim(drag.ra+dx*scale/Math.max(.15,Math.cos(drag.dec*d2r)),drag.dec+dy*scale);
  };
  atlas.onpointerup=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    if(!drag.moved){
      const [x,y]=pointer(e);let best=18;
      for(const p of positions){
        const d=Math.hypot(p.x-x,p.y-y);
        if(d<best){best=d;star=p.s;}
      }
      note('found','');update();
    }
    drag=null;
  };
  atlas.onpointercancel=()=>{drag=null;};
  atlas.onkeydown=e=>{
    const move={ArrowUp:[0,1],ArrowDown:[0,-1],ArrowLeft:[1,0],ArrowRight:[-1,0]}[e.key];
    if(move){e.preventDefault();stop();const n=e.shiftKey ? .1 : 1;aim(ra+move[0]*n,dec+move[1]*n);}
  };
  return {
    enter(hash){active=true;const s=fields.find(s=>hash==='sky-'+s.anchor);if(s)focus(s);draw();},
    resize:update,leave(){active=false;stop();},suspend:stop
  };
}
