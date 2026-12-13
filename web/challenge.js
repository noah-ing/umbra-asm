/* Five anonymous windows per star. Subtracting the same median and fitting
   the same paired samples reproduces the whole-record experiment's gains. */
function judgePulses(engine,windows){
  const plots=windows.map(({values})=>{
    const rows=values.map((v,i)=>v===null?null:[i/720,v]).filter(Boolean);
    const e=Pulse.extract(rows,rows.findIndex(r=>r[0]===12/720));
    return {...e,...engine.fit(e)};
  });
  const difference=plots.reduce((s,p)=>s+p.delta,0);
  const majority=plots.reduce((s,p)=>s+Math.sign(p.delta),0);
  return {plots,difference,weighted:Math.sign(difference),majority:Math.sign(majority)};
}

function Challenge(){
  const engine=Pulse.create(decode('pulse'));
  const names=d=>d===1?'Forward':d===-1?'Reversed':'Tie';
  const pad=n=>String(n).padStart(2,'0');
  const rounds=bank.nine.map(r=>({...r,...judgePulses(engine,r.windows)}));
  let active=false,stars=[],index=0,done=false;
  const moves=[];
  const played=()=>moves.filter(Boolean).length;
  function draw(){
    const {plots}=stars[index],reveal=done||!!moves[index];
    const {w,h,c,text,dot,line}=paper('strips');
    const left=w<520?31:42,right=w-15,step=(h-29)/5;
    const X=i=>left+(right-left)*i/24;
    for(let j=0;j<=24;j+=6){
      line(X(j),6,X(j),h-26,j===12?'#4f4f46':grid,1,[2,3]);
      const label=j===0?'−24':j===24?'+24':j===12?'0 min':j===6?'−12':'+12';
      text(label,X(j),h-12,dim,'center',10);
    }
    const summary=[];
    for(const [j,event] of plots.entries()){
      const top=j*step,mid=top+step/2;
      const values=event.slots.map(row=>row?(row[1]-1)*100:null);
      const curve=(i,d)=>{
        const dt=(i-12)*2;
        return event.level[d]+event.scale[d]*Math.exp(-Math.abs(dt)/((dt<0)!==!!d?2:10));
      };
      const data=values.filter(v=>v!==null);
      const visible=data.concat(event.level,curve(12,0),curve(12,1));
      const [low,high]=bounds(visible,.18);
      const Y=y=>top+3+(step-6)*(high-y)/(high-low);
      text(pad(j+1),left/2,mid,reveal?(event.delta>0?warm:cold):dim,'center',10);
      line(0,top+step,w,top+step,grid);
      function stroke(series,color,thick){
        c.lineWidth=thick;c.strokeStyle=color;c.beginPath();
        let down=false;
        for(let i=0;i<series.length;i++){
          const y=series[i];
          if(y===null){down=false;continue;}
          const x=X(24*i/(series.length-1));
          if(down)c.lineTo(x,Y(y));else c.moveTo(x,Y(y));
          down=true;
        }
        c.stroke();
      }
      stroke(values,reveal?'#b9cfcb45':'#d3e0d970',1.15);
      if(reveal)for(const dir of [1,0]){
        stroke(Array.from({length:97},(_,i)=>curve(i/4,dir)),dir?cold:warm,1.65);
      }
      for(let k=0;k<25;k++)if(values[k]!==null){
        dot(X(k),Y(values[k]),w>600?2.7:2,ink,values[24-k]===null);
      }
      // Offer the same evidence in text without giving away the label.
      summary.push('Window '+(j+1)+' in two-minute steps, percent above or below median. '+
        values.map(v=>v===null?'gap':v.toFixed(2)).join(', '));
    }
    $('strips').setAttribute('aria-label',summary.join('. '));
  }
  function render(){
    if(!active)return;
    const star=stars[index],answer=moves[index],reveal=done||!!answer;
    const n=played(),length=stars.length;
    const won=stars.filter((s,i)=>moves[i]===s.orientation).length;
    const score=stars.filter((s,i)=>(done||moves[i])&&s.weighted===s.orientation).length;
    const correct=answer===star.orientation;
    note('points',won+' / '+n);note('cpuPoints',score+' / '+(done?length:n));
    note('position',(done?'Review':'Star')+'  '+pad(index+1)+' / '+pad(length));
    note('directions',reveal?'The same five windows with both fitted curves. The brighter points are TESS measurements.':
      'Five windows, one star. Look for a sharp rise and a slower fade. Some records run backwards.');
    $('calls').hidden=reveal;$('answer').hidden=!reveal;
    $('afterNine').hidden=!(done||reveal&&star.tic===425064757);
    $('finish').hidden=done;$('restart').hidden=!done;
    if(reveal){
      note('outcome',(answer?(correct?'Correct':'Missed')+' · ':'')+names(star.orientation));
      note('machine','Assembly chose '+names(star.weighted).toLowerCase());
      note('advance',done?'Review next →':index===length-1?'Finish →':'Next star →');
      note('stripKey','Orange rises quickly. Blue fades quickly. A colored row number marks the better fit. Each row has its own scale.');
    }else{
      note('stripKey','Each row shows 48 minutes with its own brightness scale. A gap in the line means a missing measurement.');
    }
    const list=$('progress');list.replaceChildren();
    for(let j=0;j<length;j++){
      const b=document.createElement('button');
      b.textContent=j+1;b.disabled=!done;
      b.setAttribute('aria-current',j===index);
      let info='Star '+(j+1);
      if(moves[j]){
        const hit=moves[j]===stars[j].orientation;
        b.dataset.result=hit?'hit':'miss';info+=hit?', correct':', missed';
      }
      b.setAttribute('aria-label',info);
      b.onclick=()=>{index=j;render();top();};
      list.append(b);
    }
    if(reveal){
      note('gameTitle',done?'Round complete':'TIC '+star.tic);
      note('gameNote',done?
        'Assembly called '+score+' of nine correctly. The sample is too small to demonstrate reliable performance. Select a number above to inspect any record.':
        'The program adds up how much better the orange curve fits than the blue one. One large peak can outweigh several smaller ones.');
      const stats=[['TESS sector',star.sector],['Your call',answer?names(answer):'Skipped'],
        ['Actual order',names(star.orientation)],['Assembly',names(star.weighted)],
        ['Equal votes',names(star.majority)],['Fast rise fits',star.plots.filter(p=>p.delta>0).length+' of 5']];
      if(done)stats.unshift(['TIC',star.tic]);
      readout('roundData',stats);
    }else{
      note('gameTitle','Your turn');
      note('gameNote','Choose the direction you think the measurements are running. The assembly program sees the same windows. It fits both directions before the star’s name or the answer is revealed.');
      readout('roundData',[]);
    }
    draw();
  }
  function top(){window.scrollTo(0,0);}
  function start(){
    stars=rounds.slice();
    // Only the presentation order changes. The experiment stays fixed.
    for(let i=stars.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [stars[i],stars[j]]=[stars[j],stars[i]];
    }
    moves.length=0;index=0;done=false;render();
  }
  function guess(direction){
    if(done||moves[index])return;
    moves[index]=direction;render();$('advance').focus({preventScroll:true});
  }
  $('voteForward').onclick=()=>guess(1);$('voteBackward').onclick=()=>guess(-1);
  $('advance').onclick=()=>{
    if(!done&&index===stars.length-1)done=true;
    else index=(index+1)%stars.length;
    render();top();
  };
  $('finish').onclick=()=>{done=true;render();top();};
  $('restart').onclick=()=>{start();top();};
  return {
    enter(){active=true;if(!stars.length)start();else render();},
    leave(){active=false;},
    resize(){if(active)draw();}
  };
}
