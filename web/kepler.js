/* UMBRA / Kepler bench. The catalog comparison is display-only. */
function Kepler(){
  const paths=['kepler-10','hat-p-7','kepler-90i','open'];
  const targets=[
    {title:'Kepler-10',origin:'NASA Kepler / Q1 · 2009',rows:bank.k10,reference:.8374907,start:131.5123148808},
    {title:'HAT-P-7',origin:'NASA Kepler / Q0 · 2009',rows:bank.hat,reference:2.2047354,start:120.5303014304},
    {title:'Kepler-90 i',origin:'NASA Kepler / Q3–Q5',stack:bank.stack},
    {title:'Local file',origin:'Local analysis'}
  ];
  const signal=new Uint8Array(decode('transit')),trees=new Uint8Array(decode('forest'));
  const scan=Transit.create(signal);
  const percent=x=>(100*x).toFixed(2)+'%';
  const ppm=x=>number(Math.round(1e6*x))+' ppm';
  const hours=x=>(24*x).toFixed(2)+' h';
  const phase=(t,fit)=>{const p=(t-fit.epoch)/fit.period;return p-Math.floor(p);};
  const delta=(t,fit)=>{const p=phase(t,fit);return (p-Math.round(p))*fit.period;};
  const raw=$('raw'),result=$('result'),slider=$('adjustRange');
  let active=false,subject=0,mode=0,chosen=0,stackSize=14,shift=0,custom=null;
  let task=null,runId=0,readId=0,selected=null;
  function identity(target){
    note('origin',target.origin);note('targetName',target.title);
    $('toSky').hidden=subject>2;$('toSky').href='#sky-'+paths[subject];
    $('method').href=bank.home+'/blob/main/docs/'+(mode===2||subject===2?'outliers':'transits')+'.md';
  }
  function explain(purpose,value,units,stats,finding,report,scope){
    note('purpose',purpose);note('headline',value);note('units',units);
    readout('fit',stats);note('finding',finding);note('report',report);note('scope',scope);
  }
  function caption(title,info,description){
    note('typeLabel',title);note('info',info);note('plotNote',description);
  }
  function sliderMode(name,value,min,max,position,step,fn){
    $('adjust').hidden=false;note('adjustName',name);note('adjustVal',value);
    slider.min=min;slider.max=max;slider.step=step;slider.value=position;
    slider.oninput=()=>fn(+slider.value);
  }
  function message(text){
    const {w,h,text:write}=paper('result');write(text,w/2,h/2,cold,'center',12);
  }
  function entries(list,action,selected){
    $('eventNav').hidden=false;$('eventNav').replaceChildren();
    for(let i=0;i<list.length;i++){
      const b=document.createElement('button');b.textContent=list[i];
      b.onclick=()=>action(i);b.setAttribute('aria-pressed',i===selected);$('eventNav').append(b);
    }
  }
  function plotTime(rows,fit,anomalies,test){
    const values=rows.map(p=>1e6*(p[1]-1));
    const end=rows[rows.length-1][0];
    const g=graph('raw',[0,end],bounds(values,.12));
    const {X,Y,band,line,dot,text,base,top}=g;
    note('span',end.toFixed(2)+' d  /  ppm');
    g.clip(()=>{
      if(mode===3&&test)band(rows[test.split][0],end,'#76bbd61c');
      if(mode===2&&anomalies){
        for(const peak of anomalies.peaks){
          const color=peak===anomalies.peaks[chosen]?'#ff84424d':'#dfb78326';
          band(peak.t-peak.width/2,peak.t+peak.width/2,color);
        }
      }else if(fit){
        for(const t of fit.centers)band(t-fit.duration/2,t+fit.duration/2);
      }
      const size=rows.length>3200 ? .82 : rows.length>1800 ? 1.0 : 1.25;
      for(let i=0;i<rows.length;i++){
        const t=rows[i][0],inBox=fit&&Math.abs(delta(t,fit))<fit.duration*(mode===2 ? .8 : .5);
        const color=inBox?(mode===2?'#5360607d':warm):'#aadce898';
        dot(X(t),Y(values[i]),size,color);
      }
    });
    raw.onclick=null;raw.style.cursor='default';
    if(mode===2&&anomalies?.peaks?.length){
      const peaks=anomalies.peaks;
      const used=[];
      peaks.forEach((p,i)=>{
        const x=X(p.t);line(x,top,x,base,i===chosen?warm:'#f9bb8a75',1,[3,4]);
        let labelX=x;
        while(used.some(v=>Math.abs(v-labelX)<11))labelX-=11;
        used.push(labelX);
        if(Math.abs(labelX-x)>3)line(labelX,15,x,top,dim);
        text(i+1,labelX,9,i===chosen?warm:dim,'center',10);
      });
      raw.style.cursor='pointer';
      raw.onclick=e=>{
        const x=pointer(e)[0];
        chosen=peaks.reduce((j,p,i)=>Math.abs(X(p.t)-x)<Math.abs(X(peaks[j].t)-x)?i:j,0);draw();
      };
    }
  }
  function fold(target,fit){
    const rows=target.rows;
    const model=custom||fit;
    plotTime(rows,model);
    const half=model.period*12,width=model.duration*12;
    const points=rows.map(([t,y])=>[delta(t,model)*24,1e6*(y-model.baseline)]);
    plotFold(points,[-half,half],[-width,width],{model:model.depth*1e6});
    caption('Orbits overlaid','hours  /  ppm','Blue dots are readings. Orange connects bin means. The thin line is the fitted box. Nudge the period to see the dip lose coherence. One ppm is one part per million.');
    const p=model.period;
    sliderMode('Trial period',p.toFixed(5)+' d',-150,150,shift,1,v=>{
      shift=v;
      try{custom=v?scan.fit(rows,fit.period*(1+v*.0001)):null;}
      catch{custom=null;shift=0;}
      draw();
    });
    const stats=[['Readings',number(rows.length)],['Period',p.toFixed(5)+' d'],['Fitted duration',hours(model.duration)],
      ['Depth',ppm(model.depth)],['Dimmer events',model.events],['Variance explained',percent(model.power)]];
    if(target.reference)stats.push(['Catalog comparison',target.reference.toFixed(7)+' d']);
    const report=subject===0?'A deeper, isolated dip survives. Choose Outliers to see what remains after the 20-hour signal is masked.':
      subject===1?'The five dips set the bell times in Five Transits. Look halfway between them in Outliers for a much fainter pattern.':
      'Open Periods to inspect competing peaks, then Test to see whether a fit to the early readings predicts later dimming.';
    explain('The search folds measured light at trial periods, looking for a short dip that keeps lining up.',
      (p*24).toFixed(3),custom?'hours / manual trial':'hours / strongest period',
      stats,custom?'A different clock':'What to try',custom?'The box has been refitted at this period. Return the slider to center or use the best fit below.':report,
      number(fit.trials)+' periods tested. A repeated dip can have many causes. These digits identify a trial and do not measure its uncertainty.');
    if(custom)entries(['Best fit'],()=>{shift=0;custom=null;draw();},-1);
  }
  function spectrum(target,fit,control){
    plotTime(target.rows,fit);
    const x=p=>Math.log10(p),lo=x(fit.periods[0]),hi=Math.max(lo+.0001,x(fit.periods[fit.periods.length-1]));
    const ticks=[.5,.65,.8,1,1.5,2,3,4,5,7,10,15,20];
    const max=Math.max(fit.power,control.power,...fit.powers,...control.powers)*112;
    const labels=ticks.filter(p=>p>=.5&&x(p)<=hi);
    const g=graph('result',[lo,hi],[0,max||1],{left:42,xTicks:labels.filter((p,i)=>{
      const screen=result.clientWidth-60;
      return i===0||((x(p)-x(.5))/(hi-lo)*screen>35&&((x(p)-x(labels[i-1]))/(hi-lo)*screen>32||i%2===1));
    }).map(x),xFormat:t=>String(+Math.pow(10,t).toPrecision(4))});
    const {X,Y,line}=g;
    // Keep the maximum in every display column so narrow peaks survive.
    function bars(curve,color){
      const columns=new Float64Array(Math.ceil(g.w)+1);
      for(let i=0;i<curve.periods.length;i++){
        const j=Math.round(X(x(curve.periods[i])));
        columns[j]=Math.max(columns[j],curve.powers[i]);
      }
      for(let j=0;j<columns.length;j++)if(columns[j]>0)line(j,Y(0),j,Y(100*columns[j]),color,1);
    }
    g.clip(()=>{bars(fit,'#a7dfeaab');bars(control,'#b0a49285');});
    const peak=selected||fit;
    const xx=X(x(peak.period));
    line(xx,g.top,xx,g.base,warm,1.3);g.dot(xx,Y(100*peak.power),3.5,warm);
    const choices=[fit,...fit.alternatives];
    entries(choices.map(p=>p.period.toFixed(4)+' d'),i=>{selected=choices[i];draw();},choices.indexOf(peak));
    result.style.cursor='crosshair';
    result.onclick=e=>{
      const trial=10**g.invert(pointer(e)[0]);
      try{selected=scan.fit(target.rows,trial);draw();}catch{}
    };
    caption('Period search','days  /  %','Days on a logarithmic axis. Blue shows variance explained, gray shows one shuffle. Tap the plot to fit any period. The four buttons select refined peaks.');
    const manual=peak!==fit;
    explain('A short period can also appear at multiples of itself. Compare the other peaks before accepting the winner.',
      peak.period.toFixed(5),manual?'days / selected trial':'days / best period',
      [['Selected score',percent(peak.power)],['Best score',percent(fit.power)],['Best shuffled',percent(control.power)],
       ['Trial periods',number(fit.trials)],['Box windows',number(fit.boxes)]],
      'How much does timing matter?',
      'The control keeps every time stamp and shuffles the fluxes once. Even a shuffled record has a best period.',
      'Window counts include overlapping boxes and sparsely sampled boxes that the search can reject. Scores are fractions of variance, not detection probabilities.');
  }
  function outliers(target,fit,anomalies){
    const {peaks,total,trees}=anomalies;
    plotTime(target.rows,fit,anomalies);
    const peak=peaks[chosen];
    if(!peak){
      message('No qualifying windows');
      caption('Residual search','days','Too few usable windows or too little variation after masking.');
      explain('The forest needs coverage before, during and after each dip.','—','no ranked dips',
        [['Available windows',number(total)]],'Try a longer record','A missing result does not rule out an event.','');return;
    }
    const {t,width,depth,score,count}=peak;
    const unmasked=Outliers.residuals(target.rows,fit);
    const window=unmasked.filter(r=>Math.abs(r[0]-t)<width*2.25);
    const flank=window.filter(r=>Math.abs(r[0]-t)>width*.5&&Math.abs(r[0]-t)<=width*1.5);
    const base=flank.reduce((s,r)=>s+r[1],0)/flank.length;
    plotFold(window.map(([day,y])=>[(day-t)*24,(y-base)*1e6]),[-54*width,54*width],[-12*width,12*width],{bins:18});
    caption('Rank '+(chosen+1)+' · local dip','hours  /  ppm','Time is relative to the ranked center. Dark points above are masked. Below, orange shows bin means relative to the pooled flanks. The depth estimate weights both flanks equally.');
    entries(peaks.map((p,i)=>'N° '+(i+1)),i=>{chosen=i;draw();},chosen);
    const stats=[['Local drop',ppm(depth)],['Window width',hours(width)],['Points inside',count],
      ['Orbital phase',phase(t,fit).toFixed(3)],['Isolation score',score.toFixed(3)],['Windows scored',number(total)]];
    const k10=subject===0&&chosen===0,hat=subject===1;
    const title=k10?'A second planet’s timing':hat?'Halfway around the orbit':'A candidate for inspection';
    const text=k10?'The center falls 8.2 minutes after a catalog transit of Kepler-10 c, within one sample interval. A 33-day record cannot measure its 45-day orbit.':
      hat?'Four of the five dips cluster near phase 0.5, when HAT-P-7 b passes behind the star. Rank 2 is off that pattern. Phase alone cannot identify the cause.':
      'The score ranks how easily the trees separate a window from the others. An unusual drop could be an eclipse, stellar variability or a detector artifact.';
    explain('Mask the repeating signal. Train '+trees+' isolation trees on what remains, then rank unusual dips without knowing their dates.',
      t.toFixed(4),'days from first reading',stats,title,text,
      'The model trains and ranks on the same record. Its score is a relative ranking, not a probability of finding a planet.');
  }
  function test(target,fit,hold,control){
    if(!hold||hold.depth===null){
      plotTime(target.rows,fit);message('No usable test windows');
      caption('Prediction','days','The chronological split lacks sufficient coverage.');
      explain('The first 70% must contain enough data to fit a period and the last 30% must cover a predicted dip.','—','insufficient coverage',[],'Check the sampling','Consider a longer observing interval.','');return;
    }
    const {split,centers,depth,train,dimmer,windows,count}=hold;
    plotTime(target.rows,train,null,hold);
    const rest=target.rows.slice(split),values=rest.map(p=>1e6*(p[1]-train.baseline));
    const g=graph('result',[rest[0][0],rest[rest.length-1][0]],bounds(values,.12));
    g.clip(()=>{
      for(const t of centers)g.band(t-train.duration/2,t+train.duration/2);
      for(let i=0;i<rest.length;i++){
        const t=rest[i][0],inside=Math.abs(delta(t,train))<train.duration*.5;
        g.dot(g.X(t),g.Y(values[i]),inside?2:1.45,inside?warm:'#a6dce69e');
      }
    });
    caption('Held-out readings','days  /  ppm','The shaded part of the record above is magnified here. Orange readings fall inside the frozen prediction windows. Flux is relative to the training baseline.');
    explain('Fit a period using the first 70% of observations. Freeze it and predict the remaining 30%.',
      dimmer+' / '+windows,'sampled windows dimmer',
      [['Training readings',number(split)],['Training period',train.period.toFixed(5)+' d'],
       ['Test readings',number(rest.length)],['In-window points',count],['Test drop',ppm(depth)],
       ['Full-data score',percent(fit.power)],['Shuffled score',percent(control.power)]],
      'What counts as a hit?',
      'A window counts when its mean brightness falls below the average of the test readings outside all predicted dips.',
      'Sparse windows may contain a single point. The split tests the fitted clock. The mission pipeline already processed these data.');
  }
  function stack(target){
    const data=target.stack;
    const {events,inside,depth,dimmer}=replay(data.windows,stackSize);
    raw.onclick=null;raw.style.cursor='default';note('span',events.length+' / 14 windows');
    const g=graph('raw',[-12,12],[.5,14.5],{yTicks:[1,4,7,10,14],left:32,xTicks:[-12,-8,-4,0,4,8,12]});
    g.clip(()=>{
      g.band(-1.4,1.4);
      data.windows.forEach((ev,i)=>{
        const y=g.Y(14-i);
        for(const [x,f] of ev.points){
          const color=i>=stackSize?'#293336':f<0?'#ff9460':'#87c5e2';
          g.c.globalAlpha=i>=stackSize?.45:clamp(Math.abs(f)/350,.15,1);
          g.c.fillStyle=color;g.c.fillRect(g.X(x-.215),y-.37*(g.base-g.top)/14,(g.right-g.left)*.43/24,(g.base-g.top)*.74/14);
        }
      });
    });
    const points=events.flatMap(w=>w.points);
    plotFold(points,[-12,12],[-1.4,1.4],{bins:24});
    caption('Combined readings','hours  /  ppm','Each row above is one predicted transit. Orange means fainter, blue brighter. Add windows to the combined plot below. The orange line joins hourly means.');
    sliderMode('Windows combined',stackSize+' of 14',1,14,stackSize,1,v=>{stackSize=v;draw();});
    explain('A neural network helped identify this planet. Replay part of that signal by stacking real measurements at the published transit times.',
      Math.abs(depth).toFixed(1),depth>=0?'ppm below baseline':'ppm above baseline',
      [['Published period',data.period_days+' d'],['Transit width','2.8 h'],['Windows dimmer',dimmer+' of '+stackSize],
        ['Readings',points.length],['Inside predicted dip',inside]],
      'Can you see it in one pass?',
      'Try a single window, then add the other thirteen. Each measurement can be noisier than the dip we want to see.',
      'This guided replay uses the published orbit from Shallue & Vanderburg. It does not retrain their network or establish a discovery.');
  }
  function draw(){
    if(!active)return;
    const target=targets[subject],solution=target.solution;
    $('recover').hidden=subject!==0;
    identity(target);toggle('targets',subject);toggle('analysis',mode);
    $('opening').hidden=subject!==3;$('observations').hidden=!target.rows&&!target.stack;
    $('adjust').hidden=$('eventNav').hidden=true;$('analysis').hidden=!solution;
    $('runBar').hidden=!solution&&subject!==2;$('rerun').hidden=subject===2;
    result.onclick=null;result.style.cursor='default';
    $('rawTitle').firstElementChild.textContent=subject===2?'Orbit stack':mode===2?'Masked record':'Starlight';
    if(target.stack){stack(target);return;}
    if(!target.rows){
      explain('Look for repeated dips, compare a control and rank unusual events in a single observation file.','—','waiting for measurements',[],
        'Start with a known star','Try a bundled observation first. It gives a reference for the plots and a benchmark for the search.','Your chosen file stays on this device.');return;
    }
    if(!solution){
      plotTime(target.rows);
      message(target.error?'Search unavailable':'Searching the light curve…');
      caption('Period search','','Time in days from the first reading. Brightness in parts per million relative to normalized flux 1.');
      explain('The assembly kernel tests possible periods using only time and brightness.',target.error?'—':'…',
        target.error?'check input':'testing trial periods',[],target.error?'Check the measurements':'',target.error||'','');return;
    }
    const {fit,nullFit,anomalies,validation}=solution;
    if(mode===0)fold(target,fit);
    if(mode===1)spectrum(target,fit,nullFit);
    if(mode===2)outliers(target,fit,anomalies);
    if(mode===3)test(target,fit,validation,nullFit);
  }
  function stop(){
    if(task)task.terminate();
    task=null;runId++;
  }
  function start(){
    stop();const target=targets[subject];
    if(!target.rows||target.solution){draw();return;}
    const id=runId,job={rows:target.rows,transit:signal,forest:trees};
    target.error=null;draw();
    function finish(response){
      if(id!==runId)return;
      stop();target.solution=response.solution;target.error=response.error;draw();
    }
    function local(){
      if(task)task.terminate();task=null;
      setTimeout(()=>{
        if(id!==runId)return;
        try{finish({solution:reduceLight(job)});}catch(e){finish({error:e.message});}
      },20);
    }
    try{
      task=worker(bank.reducer);
      task.onmessage=e=>finish(e.data);task.onerror=local;task.postMessage(job);
    }catch{local();}
  }
  function reset(){
    chosen=shift=0;custom=selected=null;
  }
  function switchTo(i,view=0){
    subject=i;mode=view;reset();start();
  }
  select('analysis',i=>{mode=i;reset();draw();});
  select('targets',i=>{
    if(location.hash==='#'+paths[i])switchTo(i);
    else location.hash=paths[i];
  });
  $('rerun').onclick=()=>{reset();targets[subject].solution=null;start();};
  $('file').onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    const id=++readId;
    e.target.value='';note('fileStatus','Reading on this device…');
    try{
      const isFits=/\.fits?$/i.test(file.name);
      if(file.size>(isFits?Fits.maxBytes:2097152))throw Error(isFits?'FITS files must be 128 MiB or less.':'CSV files must be 2 MiB or less.');
      const data=isFits?Fits.read(await file.arrayBuffer()):fromCSV(await file.text());
      checkSampling(data.rows);
      if(id!==readId)return;
      const origin=isFits?data.mission+' / '+(data.mission==='TESS'?'sector ':'quarter ')+data.quarter:'Local / normalized CSV';
      targets[3]={title:data.target,origin,rows:data.rows,start:data.origin,ref:data.bjdRef};
      note('fileStatus',number(data.rows.length)+' samples loaded locally.'+(isFits?' Group size '+data.bin+'.':''));
      if(active&&subject===3)switchTo(3);
    }catch(e){if(id===readId)note('fileStatus',e.message);}
  };
  $('export').onclick=()=>{
    const t=targets[subject];
    const summary=m=>m&&({period_days:m.period,epoch_days:m.epoch,duration_days:m.duration,
      depth:m.depth,baseline:m.baseline,explained:m.power,supported_events:m.events,centers:m.centers,
      trials:m.trials,boxes:m.boxes,alternatives:m.alternatives});
    let record={target:t.title,source:t.origin};
    if(t.stack){
      const {depth,inside,dimmer}=replay(t.stack.windows,stackSize);
      Object.assign(record,{guided:true,period_days:t.stack.period_days,windows:stackSize,depth_ppm:depth,inside,dimmer});
    }else{
      const {fit,nullFit,anomalies,validation:v}=t.solution;
      Object.assign(record,{time_origin_days:t.start,bjd_reference:t.ref??(subject<2?2454833:undefined),samples:t.rows.length,
        search:summary(fit),shuffled:summary(nullFit),selected:summary(custom||selected),
        test:v&&{...v,train:summary(v.train)},forest:{seed:2026,...anomalies}});
    }
    download(new Blob([JSON.stringify(record,null,2)+'\n'],{type:'application/json'}),'UMBRA-'+paths[subject]+'.json');
  };
  result.onkeydown=e=>{
    const d=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0;
    if(!d)return;
    if(subject===2){e.preventDefault();stackSize=clamp(stackSize+d,1,14);draw();}
    else if(mode===2&&targets[subject].solution){
      e.preventDefault();chosen=clamp(chosen+d,0,Math.max(0,targets[subject].solution.anomalies.peaks.length-1));draw();
    }
  };
  return {
    enter(hash){
      active=true;
      const i=hash==='eclipse'?1:Math.max(0,paths.indexOf(hash));
      switchTo(i,hash==='outliers'||hash==='eclipse'?2:0);
    },
    leave(){active=false;stop();},resize:draw
  };
}
