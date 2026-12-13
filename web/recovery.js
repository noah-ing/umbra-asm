/* The training worker only gets the two input light curves. Q2 is a local
   replay of a holdout that was recorded in Git before its flux was scored. */
function Recovery(){
  const {first,later,intervening}=bank.quarters;
  first.rows=bank.k10;
  const records=[first,intervening,later];
  let active=false,mode='fit',model=null,job=null,serial=0;
  const drop=w=>w.depth===null?'gap':Math.round(w.depth*1e6)+' ppm';
  const bk=t=>t.toFixed(4);
  const prediction=()=>[1,2].map(i=>model.epoch+i*model.period);
  function strips(){
    const {w,h,c,line,dot,text}=paper('records');
    const left=w<530?36:53,right=w-13,spacing=h/3;
    for(const [index,record] of records.entries()){
      const {rows,origin,number}=record;
      const blind=index===1&&mode!=='test';
      const lo=rows[0][0],hi=rows[rows.length-1][0];
      const top=index*spacing+12,bottom=(index+1)*spacing-9;
      const X=t=>left+(t-lo)*(right-left)/(hi-lo);
      const Y=ppm=>top+(bottom-top)*(306-ppm)/966;
      if(index>0)line(0,top-12,w,top-12,grid);
      text('Q'+number,left/2,(top+bottom)/2,blind?dim:ink,'center',12);
      line(left,Y(0),right,Y(0),'#303434');
      if(!blind){
        c.save();c.beginPath();c.rect(left,top,right-left,bottom-top);c.clip();
        c.fillStyle='#a6deea8f';
        for(const [t,f] of rows)c.fillRect(X(t)-.77,Y((f-1)*1e6)-.77,1.54,1.54);
        c.restore();
      }
      if(!model||!active)continue;
      const predicted=blind?prediction().map(t=>({t:t-origin,time:t})):
        Clock.predict(model,record,mode==='half'?2:1);
      for(const item of predicted){
        const x=X(item.t);
        const extra=mode==='half'&&index!==1&&item.cycle%2;
        const color=extra?'#f0e8d5':warm;
        line(x,top-3,x,bottom-1,color,1.1,blind?[2,4]:[]);
        dot(x,top-3,2.9,color);
        if(blind)text(bk(item.time),clamp(x,left+26,right-26),bottom-2,warm,'center',10);
      }
      if(blind)text('Q2 HELD OUT',left+(right-left)*.41,Y(0),dim,'center',10);
    }
  }
  function closeups(events){
    const {c,w,h,text,line,dot}=paper('windows');
    const n=events.length,span=w/n,small=w<520;
    events.forEach(({event,record},i)=>{
      const left=span*i+(small?6:13),right=span*(i+1)-(small?6:13),lo=32,hi=h-45;
      const {t,baseline}=event;
      const X=hours=>(left+right)/2+hours*(right-left)/16;
      const Y=ppm=>lo+(hi-lo)*(300-ppm)/962;
      if(i)line(span*i,13,span*i,h-12,grid);
      text('Q'+record.number+'   '+bk(event.time),X(0),16,ink,'center',small?10:11);
      c.fillStyle='#ff7e4820';c.fillRect(X(-2.5),lo,X(2.5)-X(-2.5),hi-lo);
      line(left,Y(0),right,Y(0),'#435457');line(X(0),lo,X(0),hi,'#8d512c',1,[2,6]);
      if(event.depth!==null){
        let prev;
        for(const [day,y] of record.rows){
          const dx=(day-t)*24;
          if(Math.abs(dx)>7.5)continue;
          const x=X(dx),v=Y((y-baseline)*1e6);
          if(prev&&dx-prev[2]<.76)line(prev[0],prev[1],x,v,'#b2d2d959',1.1);
          dot(x,v,small?1.75:2.25,Math.abs(dx)<=2.5?warm:cold);
          prev=[x,v,dx];
        }
        line(X(-2.5),Y(-event.depth*1e6),X(2.5),Y(-event.depth*1e6),warm,1.75);
      }
      for(const n of [-5,0,5])text(n,X(n),hi+8,dim,'center',10);
      text(drop(event),X(0),h-14,warm,'center',small?12:14);
    });
  }
  function present(){
    if(!active)return;
    const revealed=mode==='test',short=mode==='half';
    for(const id of ['halfPeriod','reveal','startAgain'])$(id).disabled=!model;
    strips();
    if(!model){
      const {text,w,h}=paper('windows');
      text('Scanning two records…',w/2,h/2,cold,'center',12);return;
    }
    const full=[first,later].flatMap(record=>Clock.predict(model,record).map(event=>({event,record})));
    const extra=[first,later].flatMap(record=>Clock.predict(model,record,2).filter(e=>e.cycle%2!==0).map(event=>({event,record})));
    const test=revealed?Clock.check(model,intervening):[];
    closeups(revealed?test.map(event=>({event,record:intervening})):short?extra:full);
    note('testTitle',revealed?'Both windows dimmed':short?'A faster orbit?':'Three events');
    note('period',revealed?'2 / 2':(model.period/(short?2:1)).toFixed(5));
    note('periodUnit',revealed?'predicted dips observed':short?'days / alternative':'days / inferred period');
    note('zoomTitle',revealed?'The two predictions':short?'Three extra predictions':'The original events');
    note('reveal',revealed?'Hide test data':'Reveal Q2');
    note('halfPeriod',short?'Show full period':'Try half period');
    note('interpret','Each row above has its own time scale. The dates are in Kepler days (BKJD). Below, each shaded span lasts five hours. The line marks its mean brightness relative to the two flanks. Gaps stay empty.');
    if(short){
      note('explanation','A shorter orbit can line up with the same three events. At half the period the planet should also cross the star three more times in the two records.');
      readout('timings',extra.map(({event})=>['Day '+bk(event.time),drop(event)]));
      note('testName','Three missing dips');
      note('testResult','White ticks show the extra crossings. The original three dim by hundreds of parts per million. None of the extra windows does.');
      readout('evidence',full.map(({event})=>['Original · '+bk(event.time),drop(event)]));
      note('limit','A negative drop means the window was brighter than its surroundings. This test disfavors the half period. Other explanations remain possible.');
    }else if(revealed){
      note('explanation','The clock was frozen before the Q2 brightness measurements were inspected. Neither window was moved or widened to fit the test data.');
      readout('timings',test.map(w=>['Day '+bk(w.time),drop(w)]));
      note('testName','How unusual are these dips?');
      note('testResult','Slide the same five-hour window across the entire quarter. Count the sampled windows with a drop at least as deep as each prediction.');
      readout('evidence',test.map((w,i)=>['Prediction '+(i+1),w.atLeastAsDeep+' of '+number(w.total)]));
      note('limit','Windows overlap. These counts are descriptive. This is a recovery of a known planet using a Lightkurve export of NASA Kepler Q2.');
    }else{
      note('explanation','After masking the 20-hour signal, the model ranks one deep dip in Q1 and two in Q6. Assume the last two are consecutive. Ten orbits then fit between the first and last dips.');
      readout('timings',[['Q1 · highest rank',bk(model.centers[0])],['Q6 · second rank',bk(model.centers[1])],
        ['Q6 · highest rank',bk(model.centers[2])],['Orbits spanned',model.cycles]]);
      note('testName','Two predictions for Q2');
      note('testResult','The two marks on the empty row show where the next dips should fall. Reveal the middle record to see what Kepler measured.');
      readout('evidence',prediction().map((t,i)=>['Prediction '+(i+1),bk(t)]));
      note('limit','Q2 falls between the two training records in time. This is a retrospective test on a known system. The model receives no catalog period.');
    }
  }
  function start(){
    if(model||job){present();return;}
    const current=++serial;
    const input={pair:[first.rows,later.rows],transit:decode('transit'),forest:decode('forest')};
    present();
    function done({solution,error}){
      if(current!==serial)return;
      job?.terminate();job=null;
      if(error){reportError(Error(error));return;}
      const answer=solution;
      model=Clock.infer({...answer[0],origin:first.origin},{...answer[1],origin:later.origin});
      present();
    }
    function local(){
      job?.terminate();job=null;
      setTimeout(()=>{if(current===serial)done({solution:reduceLight(input)});},20);
    }
    try{
      job=worker(bank.reducer);job.onmessage=e=>done(e.data);job.onerror=local;job.postMessage(input);
    }catch{local();}
  }
  $('reveal').onclick=()=>{mode=mode==='test'?'fit':'test';present();};
  $('halfPeriod').onclick=()=>{mode=mode==='half'?'fit':'half';present();};
  $('startAgain').onclick=()=>{mode='fit';present();};
  return {enter(hash){active=true;mode=hash==='reveal'?'test':'fit';start();},
    leave(){active=false;serial++;job?.terminate();job=null;},resize:present};
}
