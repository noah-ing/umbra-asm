/* The TESS viewer. The star is illustrative. Every white point comes
   from the selected light curve. Orange and blue are least-squares fits. */
function Tess(){
  const scanner=Pulse.create(decode('pulse'));
  const example={...bank.tess,target:'LP 310-34',quarter:20};
  const slider=$('sample'),play=$('pulsePlay'),flip=$('flipTime'),picks=$('eventPicks');
  const pct=y=>(y-1)*100, flux=e=>e>999?e.toExponential(1):sign(e,2);
  let active=false,playing=false,reverse=false,series,rows,model,which=0;
  let sample=12,frame,started,offset,readId=0;
  const current=()=>model.peaks[which];
  const end=()=>rows.at(-1)[0];
  const date=t=>series.origin+(reverse?end()-t:t);
  $('dwarf').src=bank.sun;

  function choose(i){
    pause();which=i;sample=12;
    toggle('eventPicks',which);
    const e=current();
    const fit=e.gain.map(score=>e.total>0?(100*score/e.total).toFixed(1)+'%':'—');
    note('pulseCaption','Peak '+(i+1)+' · day '+e.t.toFixed(3));
    readout('pulseResult',[
      ['Center, BTJD',date(e.t).toFixed(5)],
      ['Paired readings',2*e.pairs.length+' of 24'],
      ['Orange fit',fit[0]],['Blue fit',fit[1]]
    ]);
    const favor=e.delta>0?'Fast rise':e.delta<0?'Slow rise':'Even match';
    note('pulseName','Peak '+(i+1)+'  /  '+favor);
    note('pulseNote','Each percentage is the fraction of local variation explained by a pulse and a constant. '+
      (series===example&&i===3?
      'This peak disagrees with the majority. A larger flash just to one side makes a single pulse a poor fit.':
      'Pairing samples equally far from the peak gives both curves the same coverage.'));
    if(active){timeline();show();}
  }
  function timeline(){
    const peak=current();
    const g=graph('sector',[0,end()],bounds(rows.map(r=>pct(r[1])),.13),{top:23,left:39});
    const {X,Y,c,text,top,base,line}=g;
    g.clip(()=>{
      c.fillStyle='#b4e2ec83';
      for(const [t,v] of rows)c.fillRect(X(t)-.6,Y(pct(v))-.6,1.2,1.2);
    });
    const positions=[];
    for(const [i,e] of model.peaks.entries()){
      const color=e===peak?warm:ink,x=X(e.t);
      line(x,top,x,base,e===peak?'#ff935fa0':'#e2ddd349',1,[2,3]);
      g.dot(x,Y(e.peak),e===peak?3.4:2.5,color);
      let label=x;
      while(positions.some(p=>Math.abs(p-label)<12))label-=12;
      positions.push(label);
      if(label!==x)line(label,15,x,top,dim);
      text(i+1,label,10,color,'center');
    }
    $('sector').onclick=event=>{
      const t=g.invert(pointer(event)[0]);
      const i=model.peaks.reduce((a,p,j)=>Math.abs(p.t-t)<Math.abs(model.peaks[a].t-t)?j:a,0);
      choose(i);
    };
  }
  function detail(e){
    const values=e.slots.map(r=>r?pct(r[1]):null);
    const curve=(s,j)=>e.level[j]+e.scale[j]*Math.exp(-Math.abs(s)/((s<0)!==Boolean(j)?e.fast:e.slow));
    const yr=bounds([...values.filter(v=>v!==null),...e.level,curve(0,0),curve(0,1)],.13);
    const g=graph('pulsePlot',[-25,25],yr,{left:43,xTicks:[-24,-12,0,12,24]});
    const {X,Y,dot,trace,line,top,base}=g;
    g.clip(()=>{
      for(const j of [1,0])trace(Array.from({length:193},(_,i)=>[i/4-24,curve(i/4-24,j)]),j?cold:warm,1.9);
      const x=X((sample-12)*2);
      line(x,top,x,base,'#f9ecb994',1,[3,3]);
      for(let i=0;i<25;i++){
        if(values[i]==null)continue;
        const t=X((i-12)*2),v=Y(values[i]);
        dot(t,v,i===sample?4:2.7,ink,values[24-i]==null);
        if(i===sample)dot(t,v,7.2,ink,true);
      }
    });
    $('pulsePlot').onclick=event=>{
      pause();sample=clamp(Math.round(g.invert(pointer(event)[0])/2)+12,0,24);show();
    };
  }
  function show(){
    const e=current(),row=e.slots[sample],dt=(sample-12)*2;
    slider.value=sample;
    note('instant',dt===0?'At peak':sign(dt,0)+' min');
    note('rise',row?flux(pct(row[1]))+'%':'Gap');
    slider.setAttribute('aria-valuetext',(dt===0?'Peak':dt+' minutes')+
      (row?', '+flux(pct(row[1]))+' percent from median':', no sample'));
    const plate=$('starPlate');
    // An illustrative display response to the integrated flux of the field.
    // A missing exposure deliberately blanks the illustration.
    plate.style.setProperty('--gain',row?clamp(.57*row[1],.07,1):0);
    plate.style.setProperty('--glow',row?clamp(.13+1.35*(row[1]-1)):0);
    detail(e);
  }
  function observe(record,reversed,selectIndex=0){
    const values=reversed?Pulse.flip(record.rows):record.rows;
    const result=scanner.scan(values);
    if(!result.peaks.length)throw Error('No brightening has enough paired samples for a fit.');
    series=record;reverse=reversed;rows=values;model=result;
    const original=record===example;
    $('ticAtlas').hidden=!original;$('tessReset').hidden=original;
    note('ticName',series.target);
    note('ticLabel','NASA TESS / Sector '+series.quarter);
    note('sectorTitle',reverse?'Reversed record':'Measured record');
    note('sectorLength',end().toFixed(2)+' d / %');
    flip.setAttribute('aria-pressed',reverse);
    note('flipTime',reverse?'Restore time':'Reverse time');
    const n=model.peaks.length, back=model.peaks.filter(e=>e.delta<0).length;
    const count=Math.max(model.vote,back);
    note('vote',count+' of '+n);
    note('verdict',model.vote===back?'Split decision':model.vote>back?'favor a fast rise':'favor a slow rise');
    note('tally','The assembly program fits both shapes at '+number(model.total)+' local peaks. '+
      'The best fit in either direction selects each window. Reverse time to run the full search again.');
    note('pulseLimit',(original?'Light from nearby stars also enters this aperture. Try peak 4 for a dissenting result. ':
      'The search assumes a two-minute cadence. ')+
      'The star is an illustration. Its brightness follows the measured light. A good fit alone cannot confirm a flare.');
    picks.replaceChildren();
    for(let i=0;i<n;i++){
      const btn=document.createElement('button');btn.textContent='Peak '+(i+1);
      btn.onclick=()=>choose(i);picks.append(btn);
    }
    choose(Math.min(selectIndex,n-1));
  }
  function pause(){
    playing=false;cancelAnimationFrame(frame);play.textContent='Play';
  }
  function tick(now){
    if(!playing||!active)return;
    const pos=offset+Math.floor((now-started)/230);
    if(pos>24){pause();return;}
    if(pos!==sample){sample=pos;show();}
    frame=requestAnimationFrame(tick);
  }
  play.onclick=()=>{
    if(playing){pause();return;}
    // Start at the first exposure on a new event. Resume after a pause.
    if(sample===12||sample===24)sample=0;
    playing=true;play.textContent='Pause';offset=sample;show();
    started=performance.now();frame=requestAnimationFrame(tick);
  };
  flip.onclick=()=>observe(series,!reverse,which);
  slider.oninput=()=>{pause();sample=+slider.value;show();};
  $('tessReset').onclick=()=>{
    readId++;$('tessFile').value='';note('tessStatus','');observe(example,false);
  };
  $('tessFile').onchange=async event=>{
    const file=event.target.files[0];
    if(!file)return;
    const id=++readId;
    pause();
    try{
      if(file.size>Fits.maxBytes)throw Error('Choose an uncompressed FITS file up to 128 MiB.');
      note('tessStatus','Reading FITS…');
      const bytes=await file.arrayBuffer();
      if(id!==readId)return;
      const record=Fits.read(bytes,{twoMinute:true});
      observe(record,false);
      note('tessStatus',number(record.rows.length)+' two-minute measurements.');
    }catch(error){
      if(id===readId)note('tessStatus',error.message+' The previous record is still on screen.');
    }
  };
  return {
    enter(){ active=true;if(!model)observe(example,false);else{timeline();show();} },
    resize(){if(active){timeline();show();}},
    leave(){active=false;pause();},
    suspend:pause
  };
}
