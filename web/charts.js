/* Common linear graph paper. All marks use CSS pixels, including on phones. */
function bounds(values,margin=.09){
  const a=Math.min(...values),b=Math.max(...values),d=(b-a||Math.abs(a)||1)*margin;
  return [a-d,b+d];
}
function graph(id,xr,yr,opts={}){
  const sheet=paper(id),{w,h,c,text,line,dot}=sheet;
  const left=opts.left||52,right=w-16,top=opts.top||18,base=opts.base||h-29;
  const X=v=>left+(right-left)*(v-xr[0])/(xr[1]-xr[0]);
  const Y=v=>base-(base-top)*(v-yr[0])/(yr[1]-yr[0]);
  const invert=x=>xr[0]+clamp((x-left)/(right-left))*(xr[1]-xr[0]);
  function ticks([min,max],n){
    const rough=(max-min)/n,p=10**Math.floor(Math.log10(rough));
    const step=p*[1,2,2.5,5,10].find(a=>a*p>=rough);
    const out=[];
    for(let i=Math.ceil(min/step);i<=max/step&&out.length<30;i++)out.push(+(step*i).toPrecision(8));
    return out;
  }
  function fmt(v){
    const s=String(v);
    return (s.length>7?v.toExponential(0):s).replace('-','−');
  }
  if(!opts.blank){
    for(const y of opts.yTicks||ticks(yr,Math.max(3,Math.floor((base-top)/30)))){
      line(left,Y(y),right,Y(y),y===0?'#414849':grid);
      text((opts.yFormat||fmt)(y),left-7,Y(y),dim,'right',10);
    }
    for(const x of opts.xTicks||ticks(xr,Math.floor((right-left)/54))){
      line(X(x),base,X(x),top,grid);
      text((opts.xFormat||fmt)(x),clamp(X(x),17,w-17),base+15,dim,'center',10);
    }
  }
  function clip(draw){
    c.save();c.beginPath();c.rect(left,top,right-left,base-top);c.clip();draw();c.restore();
  }
  function band(x1,x2,color='#ff814721'){
    c.fillStyle=color;const start=clamp(X(x1),left,right),end=clamp(X(x2),left,right);
    if(end>start)c.fillRect(start,top,Math.max(1,end-start),base-top);
  }
  function trace(points,color,width=1.4){
    c.strokeStyle=color;c.lineWidth=width;c.beginPath();
    let down=false;
    for(const p of points){
      if(p==null){down=false;continue;}
      const x=X(p[0]),y=Y(p[1]);
      if(!down){c.moveTo(x,y);down=true;}else c.lineTo(x,y);
    }
    c.stroke();
  }
  function bin(points,n,range=xr){
    const sums=new Float64Array(n),counts=new Int32Array(n);
    const step=(range[1]-range[0])/n;
    for(const [t,y] of points){
      const i=Math.floor((t-range[0])/step);
      if(i>=0&&i<n){sums[i]+=y;counts[i]++;}
    }
    const bins=[];
    for(let i=0;i<n;i++)bins.push(counts[i]?[range[0]+(i+.5)*step,sums[i]/counts[i]]:null);
    return bins;
  }
  return {...sheet,X,Y,left,right,base,top,clip,band,trace,bin,invert};
}
function plotFold(points,domain,interval,options={}){
  const data=points.filter(([x])=>x>=domain[0]&&x<=domain[1]);
  if(!data.length)return;
  const yr=bounds(data.map(p=>p[1]).concat([0]),.11);
  const g=graph('result',domain,yr),{X,Y,dot,line,band,bin,trace}=g;
  g.clip(()=>{
    band(...interval);
    const opacity=data.length>1400?'#93cbd84e':data.length>450?'#9bdcec73':'#a3dce1a1';
    for(const [x,y] of data)dot(X(x),Y(y),data.length>450?1.25:1.85,opacity);
    const center=options.center??0;
    line(X(center),g.top,X(center),g.base,'#fd95625e',1,[3,5]);
    const means=bin(data,options.bins||Math.min(54,Math.floor(g.w/10)));
    trace(means,warm,1.7);
    for(const p of means)if(p)dot(X(p[0]),Y(p[1]),2.1,warm);
    if(options.model){
      const [a,b]=interval,d=-options.model;
      trace([[domain[0],0],[a,0],[a,d],[b,d],[b,0],[domain[1],0]],'#fff3d99a',1);
    }
  });
  return g;
}
