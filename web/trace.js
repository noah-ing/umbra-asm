/* Explore the instrumented pulse kernel, one instruction at a time. */
function Trace(){
  const code=bank.program,recorder=decode('recorder');
  const peaks=Pulse.create(decode('pulse')).scan(bank.tess.rows).peaks;
  const slider=$('traceRange'),run=$('runTrace'),picker=$('tracePeak');
  const regs=[...Array.from({length:13},(_,i)=>'xmm'+i),'eax','esi'];
  const hex=(n,len=8)=>n.toString(16).toUpperCase().padStart(len,'0');
  const value=(v,n=7)=>Math.abs(v)<1e-5&&v!==0?v.toExponential(3):String(+v.toPrecision(n));
  let active=false,playing=false,raf,stamp,pos,record,event,lastPair;
  const listing=[],registers=[];
  function row(id,length){
    const el=document.createElement('div'),cells=[];
    for(let j=0;j<length;j++){
      const cell=document.createElement('span');el.append(cell);cells.push(cell);
    }
    $(id).append(el);return {el,cells};
  }
  for(let j=0;j<5;j++)listing.push(row('listing',4));
  row('registers',3).cells.forEach((c,i)=>c.textContent=['Reg','Value','Hex'][i]);
  for(const name of regs){
    const item=row('registers',3);
    item.cells[0].textContent=name;
    registers.push(item);
  }
  function graphPair(pair){
    const v=event.slots.map(r=>r===null?null:(r[1]-1)*100);
    const yr=bounds(v.filter(x=>x!==null),.18);
    const g=graph('scopePlot',[-25,25],yr,{top:14,left:42,xTicks:[-24,-12,0,12,24],
      yFormat:x=>x+'%',xFormat:x=>x===0?'0 min':x});
    const {X,Y,dot,line,trace,base,top}=g;
    const k=pair?event.pairs[pair-1][0]:0;
    g.clip(()=>{
      if(k)line(X(-2*k),top+1,X(2*k),top+1,'#c67550');
      trace(v.map((y,i)=>y===null?null:[2*(i-12),y]),'#97c8d77a');
      for(let i=0;i<v.length;i++){
        if(v[i]===null)continue;
        const x=X(2*(i-12)),y=Y(v[i]),selected=Math.abs(i-12)===k;
        if(selected){
          line(x,top,x,base,'#ff865b7e',1,[2,3]);dot(x,y,7,warm,true);
        }
        dot(x,y,selected?4:2.4,selected?warm:cold,v[24-i]===null);
      }
    });
    lastPair=pair;
  }
  function describe(pc,frame){
    const [,,word,op,args]=code[pc], [dest,src]=args.split(', ');
    const i=regs.indexOf(dest);
    let update=i>=0?dest+' = '+value(frame.values[i]):'';
    let text='';
    if(pc<=8)text='Start both fits at the center sample. The two templates have the same value at the peak.';
    else if(pc<=10)text='Use two eight-byte slots for each pair of measurements and template weights.';
    else if(pc<=14)text=['Read the earlier brightness, in percentage points above the median.',
      'Read the later brightness at the same distance from the center.',
      'Read the weight for a fast rise.','Read the weight for a slow fade.'][pc-11];
    else if(pc<=17)text='Accumulate the sum of template weights. Reversing each pair leaves this sum unchanged.';
    else if(pc<=20)text='Add the earlier and later brightness readings to the running total.';
    else if(pc<=26)text='Multiply brightness by the fast-rise template and accumulate the paired products in xmm5.';
    else if(pc<=32)text='Swap the two weights and accumulate the slow-rise products in xmm6.';
    else if(pc<=36)text='Accumulate the sum of squared brightness readings.';
    else if(pc<=40)text='Accumulate the squared template weights. Both directions share this sum.';
    else if(pc===41)text='Advance to the next pair in the input record.';
    else if(pc<=43){
      const [a,b]=frame.values.slice(13);
      update=a<b?'More pairs':'Loop complete';
      text='Compare the current slot '+a+' with the end slot '+b+'. '+(a<b?'The next iteration starts at .Lpair.':'Continue to the regression.');
    }else if(pc<=45)text='Include the center and convert the sample count to single precision.';
    else if(pc<=51)text='Divide each sum by the count to get the means for the two columns.';
    else if(pc<=55)text='Subtract the contribution of the mean. This lets each fit choose its own baseline.';
    else if(pc<=58)text='Center the two cross products using the same pair of means.';
    else if(pc<=62)text='A flare can add light. Clamp negative cross products to zero.';
    else if(pc<=68)text='Divide each centered cross product by the centered template energy to fit a pulse amplitude.';
    else if(pc<=73)text='Compute how much squared error each pulse removes compared with a flat baseline.';
    else{
      const [,,,,f,r]=record.result;
      update=f>r?'Fast rise wins':f<r?'Slow rise wins':'Equal fits';
      text='Fast rise removes '+value(f,6)+' squared percentage points of error. Slow rise removes '+value(r,6)+'.';
    }
    if(dest.startsWith('['))update=dest.slice(1,-1)+' ← '+src;
    note('traceWrite',update);note('traceBits',word.toUpperCase());
    note('opNote',text);
    $('traceSource').href=bank.home+'/blob/main/src/pulse.s#L'+code[pc][0];
    return op==='cmp'?-1:i;
  }
  function show(index){
    const {frames}=record;
    pos=clamp(index,0,frames.length-1);
    const frame=frames[pos],{pc,pair}=frame;
    if(lastPair!==pair)graphPair(pair);
    note('stepCount',(pos+1)+' / '+frames.length);
    note('phaseName',pair?'Pair '+pair+' of '+event.pairs.length+' · ±'+2*event.pairs[pair-1][0]+' min':
      pc<11?'Center sample':pc<59?'Remove the baseline':pc<69?'Pulse amplitude':'Compare fits');
    slider.value=pos;
    $('backTrace').disabled=!pos;
    $('nextTrace').disabled=pos===frames.length-1;
    $('nextPair').disabled=pc>=44||pair===event.pairs.length;
    const offset=clamp(pos-2,0,frames.length-5);
    for(let j=0;j<listing.length;j++){
      const {el,cells}=listing[j],current=offset+j;
      const [,addr,word,op,args]=code[frames[current].pc];
      const columns=[hex(addr,3),word.toUpperCase(),op,args];
      for(let k=0;k<4;k++)cells[k].textContent=columns[k];
      el.classList.toggle('current',current===pos);
    }
    const changed=describe(pc,frame);
    registers.forEach(({el,cells},i)=>{
      el.classList.toggle('selected',changed===i);
      cells[1].textContent=value(frame.values[i]);
      cells[2].textContent=hex(frame.bits[i]);
    });
  }
  function stop(){playing=false;cancelAnimationFrame(raf);run.textContent='Run';}
  function load(){
    stop();event=peaks[+picker.value||0];record=capturePulse(recorder,event);
    slider.max=record.frames.length-1;
    lastPair=null;show(26);
  }
  function step(i){stop();show(i);}
  function tick(now){
    if(!playing||!active)return;
    if(now-stamp>=56){
      show(pos+1);stamp=now;
      if(pos===record.frames.length-1){stop();return;}
    }
    raf=requestAnimationFrame(tick);
  }
  run.onclick=()=>{
    if(playing){stop();return;}
    if(pos===record.frames.length-1)show(0);
    playing=true;run.textContent='Pause';stamp=performance.now();raf=requestAnimationFrame(tick);
  };
  $('backTrace').onclick=()=>step(pos-1);
  $('nextTrace').onclick=()=>step(pos+1);
  $('firstTrace').onclick=()=>step(0);
  $('lastTrace').onclick=()=>step(record.frames.length-1);
  $('nextPair').onclick=()=>{
    const next=record.frames.findIndex((f,i)=>i>pos&&f.pc===11);
    if(next>=0)step(next);
  };
  slider.oninput=()=>step(+slider.value);
  picker.onchange=load;
  return {
    enter(){active=true;if(!record)load();else{lastPair=null;show(pos);}},
    resize(){if(active)graphPair(record.frames[pos].pair);},
    leave(){active=false;stop();},suspend:stop
  };
}
