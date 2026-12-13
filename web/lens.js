/* UMBRA / a static observer at a finite radius, looking inward.
   The assembly camera gives the full sweep from infinity to infinity.
   Subtract the incoming arc that a photon has already traced when it
   reaches the observer. Invert the remainder for a catalog direction. */
const Lens = (() => {
  const PI=Math.PI, d2r=PI/180, critical=1.5*Math.sqrt(3);
  function incoming(b,radius) {
    // Integrate from u=0 to 1/R. Stay short of the tangential ray.
    const a=b/radius, n=64;
    let sum=0;
    for(let i=0;i<=n;i++){
      const x=i/n;
      sum+= (i===0||i===n?1:i%2?4:2)/Math.sqrt(1-a*a*x*x*(1-x/radius));
    }
    return a*sum/(3*n);
  }
  function table(module,radius=30) {
    if(radius<8 || radius>180)throw new RangeError('Radius outside the atlas domain');
    // A dedicated bank avoids changing the photo being inspected.
    const k=new WebAssembly.Instance(module).exports;
    k.setup(0,45,0,1);
    k.probe_layer.value=4;
    k.pixel(1,0);
    const scale=k.probe_b.value;
    const apparent=Math.sqrt(1-1/radius)/radius;
    const min=critical+0.00008;
    const max=Math.sin(76*d2r)/apparent;
    const n=4096, beta=new Float64Array(n+1), rho=new Float64Array(n+1);
    function ray(b) {
      k.pixel(b/scale,0);
      const actual=k.probe_b.value;
      if(k.probe_end.value!==2)throw new Error('The selected ray did not escape');
      const sweep=k.probe_angle.value-incoming(actual,radius);
      return {b:actual,beta:PI-sweep,theta:Math.asin(actual*apparent)};
    }
    // Sample log(b−bcrit) so successive windings stay resolved.
    const logSpan=Math.log((max-critical)/(min-critical));
    let used=0;
    for(let i=0;i<=n;i++){
      const p=ray(critical+(min-critical)*Math.exp(i/n*logSpan));
      if(used>0 && p.beta<=beta[used-1])continue;
      beta[used]=p.beta;rho[used]=Math.tan(p.theta);used++;
    }
    function map(angle) {
      if(angle<beta[0]||angle>beta[used-1])return NaN;
      let a=0,b=used-1;
      while(b-a>1){const m=(a+b)>>1; if(beta[m]<angle) a=m; else b=m;}
      return rho[a]+(rho[b]-rho[a])*((angle-beta[a])/(beta[b]-beta[a]));
    }
    function impact(q){ return q / (Math.hypot(1,q)*apparent); }
    return {map,impact,ray,used,radius,maximum:beta[used-1],
      shadow:Math.tan(Math.asin(critical*apparent)), ring:map(0)};
  }
  function direction(ra,dec){
    const a=ra*d2r,b=dec*d2r;
    return [Math.cos(a)*Math.cos(b),Math.sin(a)*Math.cos(b),Math.sin(b)];
  }
  function basis(ra,dec){
    const a=ra*d2r,b=dec*d2r;
    const east=[-Math.sin(a),Math.cos(a),0],north=[-Math.cos(a)*Math.sin(b),-Math.sin(a)*Math.sin(b),Math.cos(b)];
    const front=direction(ra,dec), dot=(v,w)=>v[0]*w[0]+v[1]*w[1]+v[2]*w[2];
    return v=>{
      const z=dot(v,front), x=-dot(v,east), y=-dot(v,north);
      const r=Math.hypot(x,y);
      return {x:r<1e-10?0:x/r,y:r<1e-10?0:y/r,beta:Math.atan2(r,z)};
    };
  }
  return {table,critical,d2r,incoming,direction,basis};
})();
