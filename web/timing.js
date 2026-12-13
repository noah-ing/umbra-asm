/* Time both eclipses of AA Doradus. Fitting never reads the published dates. */
function Timing(){
  const K=Contacts, cross=K.crossing(decode('contact'));
  const data=K.measure(bank.binary,cross), gap=K.split(bank.binary,cross);
  const ground=bank.ground.map(([source,t,error])=>({source,t,error}));
  const shifts=[0,2633,2650,2667], kinds=['primary','secondary'];
  const format=s=>Math.abs(s)>=90?sign(s/60)+' min':sign(s)+' s';
  let index=0, choice=0, revealed=false, searchNote='';

  function compare(){
    const shift=shifts[choice], name=kinds[index], clock=K.clocks[name];
    const med=K.offset(data[name],clock,shift);
    toggle('dateShift',choice);toggle('dipKind',index);
    note('timeDelay',format(med));
    const scatter=K.median(data[name].map(e=>Math.abs(K.error(e.t,clock,shift))));
    const kind=index?'secondary':'primary';
    note('shiftResult',searchNote+(shift?
      'Median absolute error for the '+kind+' eclipse is '+scatter.toFixed(2)+' s. TESS sampled every 120 s. Small signed differences can cancel.':
      'At minute zero the clock predicts the '+kind+' eclipse. The dip comes later. Try adding 2,650 days to both dates.'));
    const [ep,pp]=K.clocks.primary,[es,ps]=K.clocks.secondary;
    readout('clockData',[
      ['Primary BJD',(2457000+ep+shift).toFixed(7)],['Period',pp.toFixed(10)],
      ['Secondary BJD',(2457000+es+shift).toFixed(6)],['Period',ps.toFixed(9)]]);
    readout('clockCompare',[
      [data.primary.length+' primary',format(K.offset(data.primary,K.clocks.primary,shift))],
      [data.secondary.length+' secondary',format(K.offset(data.secondary,K.clocks.secondary,shift))],
      [ground.length+' ground',format(K.offset(ground,K.clocks.primary,shift))]]);
    // Re-fold on the chosen epoch. Every dot remains one measured sample.
    const xr=shift?[-36,36]:[-22,142], yr=index?[-6,9]:[-42,8];
    const g=graph('timePlot',xr,yr,{left:36,top:35,xTicks:shift?[-30,-15,0,15,30]:[0,30,60,90,120],
      yTicks:index?[-4,0,4,8]:[-40,-30,-20,-10,0]});
    const {X,Y,top,base,line,text,dot}=g;
    const label=shift?'TRIAL':'PRINTED';
    text('Δ %',10,16,dim,'left',10);
    text(label,X(0),16,warm,'center',11);
    if(!shift)text('MEASURED',X(med/60),16,ink,'center',11);
    g.clip(()=>{
      for(const [t,v] of bank.binary){
        const x=K.error(t,clock,shift)/60;
        if(x<xr[0]||x>xr[1])continue;
        dot(X(x),Y((v-1)*100),g.w<500?1.05:1.4,shift?'#a9eaff85':'#a9eaff52');
      }
      line(X(0),top-4,X(0),base,warm,1.7);
      if(!shift){
        const m=X(med/60),y=Y(index?-3:-22);
        line(m,top,m,base,ink,1,[3,4]);
        line(X(0),y,m,y,warm,1.3);
        for(const x of [X(0),m])dot(x,y,3,warm);
        text(med>0?'+'+(med/60).toFixed(2)+' min':format(med),X(med/120),y-15,warm,'center',g.w<500?12:15);
      }
    });
    const detail='Minutes from the '+(shift?'trial':'printed')+' prediction in orange. Blue points show the percent change from the sector median.';
    note('timeLegend',detail);
    $('timePlot').setAttribute('aria-label',detail+' Median signed delay '+format(med)+'.');
  }

  function residuals(){
    const {pre,predictions,residuals:errors}=gap;
    const g=graph('timingFit',[0,93],[-13,13],{left:36,top:32,xTicks:[0,15,30,45,60,75,90],yTicks:[-10,-5,0,5,10]});
    const {X,Y,dot,text}=g;
    g.band(pre.primary.at(-1).n+.5,predictions[0].n-.5,'#e0f4ff0d');
    text('SEC',8,16,dim,'left',10);
    text('36 FIT',X(19),16,cold,'center');
    text('GAP',X(42.5),16,dim,'center');
    text(revealed?'44 MEASURED':'44 HIDDEN',X(69),16,revealed?warm:dim,'center');
    for(const e of pre.primary)dot(X(e.n),Y(K.error(e.t,[pre.epoch,pre.period])),2.4,cold);
    if(revealed)predictions.forEach(({n},i)=>dot(X(n),Y(errors[i]),2.4,warm));
    note('gapResult',revealed?
      'By orbital cycle, the 44 later errors run from '+sign(Math.min(...errors))+' to '+sign(Math.max(...errors))+' s. This retrospective test checks the fit. It cannot establish absolute timing accuracy.':
      'Seconds from the fitted clock by orbital cycle. Only the blue points set the period of '+(pre.period*24).toFixed(6)+' hours.');
    note('reveal44',revealed?'Hide 44':'Reveal 44');
    $('reveal44').setAttribute('aria-expanded',revealed);
  }

  select('dateShift',i=>{searchNote='';choice=i;compare();});
  select('dipKind',i=>{index=i;compare();});
  $('reveal44').onclick=()=>{revealed=!revealed;residuals();};
  $('scanDates').onclick=()=>{
    const trials=K.dates(data),best=trials[0];
    const count=trials.filter(r=>r.score<120).length;
    searchNote='Best of 400 trials. '+count+' shifts put both medians within 120 s. ';
    choice=shifts.indexOf(best.shift);
    if(choice<0)throw Error('Unexpected date search result');
    compare();
    note('scanResult','Best of 400 shifts was +'+number(best.shift)+' days. The larger of the two absolute median offsets is '+best.score.toFixed(2)+' s. '+count+' shifts put both within 120 s. About 65 orbits fit into 17 days.');
    $('dateShift').scrollIntoView({block:'center',behavior:motion()?'smooth':'auto'});
  };
  $('saveTimes').onclick=()=>{
    const shift=shifts[choice];
    const rows=[['source','kind','bjd','source_error_days','printed_oc_s','shift_days','trial_oc_s']];
    function add(e,k){
      const c=K.clocks[k];
      rows.push([e.source||'TESS11',k,(2457000+e.t).toFixed(e.source==='SW'?6:e.source?5:9),e.error??'',
        K.error(e.t,c).toFixed(4),shift,K.error(e.t,c,shift).toFixed(4)]);
    }
    for(const e of ground)add(e,'primary');
    for(const k of kinds)for(const e of data[k])add(e,k);
    download(new Blob([rows.map(r=>r.join(',')).join('\r\n')+'\r\n'],{type:'text/csv'}),'AA-DOR-'+shift+'.csv');
  };
  function draw(){ compare();residuals(); }
  return {enter:draw,resize:draw};
}
