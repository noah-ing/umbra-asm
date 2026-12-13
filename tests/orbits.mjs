// Run after "make wasm". Add --sweep for 9,010 rays. No native executable
// required. Solve the first integral by quadrature, independently of the
// assembly recurrence, its critical orbit, and the RK4 test in check.mjs.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const {instance} = await WebAssembly.instantiate(readFileSync('build/optics.wasm'));
const cam = instance.exports;
const pi = Math.PI, bc = 1.5*Math.sqrt(3), stop = 6*pi;
const star = r => r + Math.log(r-1);

// Composite Simpson rule on regularized coordinates. The square-root
// singularity at closest approach has been removed analytically.
function integrate(f, lo, hi, n = 256) {
  const h = (hi-lo)/n;
  let y = f(lo) + f(hi);
  for (let i=1; i<n; i++) y += (i%2 ? 4 : 2)*f(lo+i*h);
  return y*h/3;
}

function invert(f, lo, hi, target, steps = 46) {
  for (let i=0; i<steps; i++) {
    const m = (lo+hi)/2;
    if (f(m)<target) lo=m;
    else hi=m;
  }
  return (lo+hi)/2;
}

function orbit(b) {
  // u'² = (u−2/3)²(u+1/3) + (1/b²−1/bc²).
  const d = (bc-b)*(bc+b)/((b*bc)**2);
  if (d>0) {
    const a = Math.sqrt(d);
    // u−2/3 = a sinh(t), t goes from infinity's location to the horizon.
    const p = t => 1/Math.sqrt(1+a*Math.sinh(t)*Math.tanh(t)**2);
    const v = t => a*Math.cosh(t)/p(t);
    return {p,v,u:t=>2/3+a*Math.sinh(t),lo:Math.asinh(-2/(3*a)),
            hi:Math.asinh(1/(3*a)),peak:1,escape:false};
  }
  // 2/3−u = a cosh(t), with a chosen so t=0 is the turn. Negative t
  // is incoming, positive t outgoing. Cancel sinh(t) before evaluating.
  const a = invert(x=>x*x*(1-x),0,2/3,-d);
  const x = t => a*Math.cosh(t);
  const p = t => 1/Math.sqrt(1-x(t)-a*a/(x(t)+a));
  const v = t => Math.abs(a*Math.sinh(t))/p(t);
  const hi = Math.acosh(2/(3*a));
  return {p,v,u:t=>2/3-x(t),lo:-hi,hi,peak:2/3-a,escape:true};
}

function reference(b, dy, el) {
  const {p,v,u,lo,hi,peak,escape} = orbit(b);
  const total = integrate(p,lo,hi,1024), angle = Math.min(stop,total);
  const end = total>stop ? 0 : (escape ? 2 : 1);
  const J = t => p(t)/(1/b+v(t));
  const at = phi => invert(t=>integrate(p,lo,t,512),lo,hi,phi,38);
  const node = Math.atan2(Math.sin(el),-dy*Math.cos(el));
  let hits = 0, first;
  for(let i=0;node+i*pi<angle;i++) {
    const t = at(node+i*pi), r = 1/u(t);
    if (r<=3 || r>=18) continue;
    if (!hits) {
      const delay = escape && t>0
        ? integrate(J,lo,0)+integrate(J,0,t)+star(r)-2*star(1/peak)
        : integrate(J,lo,t)-star(r);
      first = {order:i,delay,r};
    }
    hits++;
  }
  return {angle,end,peak,hits,first};
}

const worst = {angle:0, peak:0, radius:0, delay:0, shift:0};
let rays=0, emitting=0, multiple=0;
function verify(b,dy,el) {
  const x = Math.fround(b*Math.sqrt(1-dy*dy)/scale);
  const y = Math.fround(b*dy/scale);
  cam.setup(0,el,0,1);
  cam.pixel(x,y);
  // The problem we test is the one actually seen by the binary32 kernel.
  b=cam.probe_b.value;
  const elevation=Math.fround(el)*pi/180;
  const sol = reference(b,y/Math.hypot(x,y),elevation);
  const tag = 'b='+b+' dy='+dy+' el='+el;
  assert.equal(cam.probe_end.value,sol.end,tag);
  assert.equal(cam.probe_hits.value,sol.hits,tag);
  const close = (name,expected,tol) => {
    const delta=Math.abs(cam['probe_'+name].value-expected);
    assert.ok(delta<tol,tag+' '+name+' error '+delta);
    worst[name]=Math.max(worst[name],delta);
  };
  close('angle',sol.angle,0.00005);
  close('peak',sol.peak,0.000002);
  if(sol.first) {
    const {order,r,delay}=sol.first;
    const dx=x/Math.hypot(x,y);
    const g=Math.sqrt(1-1.5/r)/(1+b*dx*Math.cos(elevation)/Math.sqrt(2*r**3));
    assert.equal(cam.probe_order.value,order,tag);
    close('radius',r,0.001);
    close('delay',delay,0.02);
    close('shift',g,0.00005);
    emitting++;
  }
  if(sol.hits>1) multiple++;
  rays++;
}
cam.setup(0,12,0,1);
cam.pixel(0,0);
assert.equal(cam.probe_angle.value,0);
assert.equal(cam.probe_end.value,1);
cam.pixel(1,0);
const scale=cam.probe_b.value;
if(process.argv.includes('--sweep')) {
  let seed=12345;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<4800;i++) verify(.01+random()*20,2*random()-1,1+random()*88);
  for(let i=0;i<1800;i++) verify(.01+random()*3,2*random()-1,1+random()*4);
  for(let i=0;i<2400;i++) verify(bc+(i%2?-1:1)*10**(-7+random()*6),2*random()-1,1+random()*88);
} else {
  for(const b of [0.052,0.5,1.75,2.5,2.598,2.59835,2.61,2.9,3.5,6,9,17]) {
    for(const dy of [-1,-.4,.15,.72,1]) verify(b,dy,12);
  }
}
for(const b of [2.59,2.61,2.59835,2.598077,2.5980763,2.5980761,2.59806,.0001,.01,.025]) verify(b,0,12);
assert.ok(emitting>0 && multiple>0);
console.log(rays+' quadrature checks passed, '+emitting+' disk rays, '+multiple+' with multiple crossings');
console.log('Max absolute differences',worst);
