import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInThisContext} from 'node:vm';
const Lens=runInThisContext(readFileSync('web/lens.js','utf8')+'\nLens');
const moduleWasm=new WebAssembly.Module(readFileSync('build/optics.wasm'));
const {d2r}=Lens;
for(const radius of [10,30,90]){
  const t=Lens.table(moduleWasm,radius);
  assert.ok(t.ring>t.shadow);
  const points=[0,.1,.5,.7].filter(b=>b<t.maximum);
  let max=0;
  for (const angle of points) {
    const direct=t.map(angle), secondary=t.map(-angle);
    assert.ok(direct>=t.ring&&secondary<=t.ring&&secondary>t.shadow);
    for(const [target,dist] of [[angle,direct],[-angle,secondary]]){
      const b=t.impact(dist);
      const v=t.ray(b);
      max=Math.max(max,Math.abs(v.beta-target));
      assert.ok(Math.abs(v.beta-target)<0.00006);
      // Independent finite-observer RK4 launch from u=1/R.
      const h=Math.PI/8192;
      let u=1/radius, du=Math.sqrt(1/b**2-u**2*(1-u)),phi=0;
      const f=x=>x*(1.5*x-1);
      while(u>0 && phi<6*Math.PI){
        const a=f(u), v2=du+h*a/2, a2=f(u+h*du/2);
        const v3=du+h*a2/2, a3=f(u+h*v2/2);
        const v4=du+h*a3, a4=f(u+h*v3);
        const step=h*(du+2*v2+2*v3+v4)/6;
        du+=h*(a+2*a2+2*a3+a4)/6;
        phi+=u+step<=0?-h*u/step:h;u+=step;
      }
      assert.ok(Math.abs(Math.PI-phi-target)<0.00006);
    }
  }
  console.log('Observer',radius,'R_s. Ring',(Math.atan(t.ring)/d2r).toFixed(4),'deg. Shadow',
    (Math.atan(t.shadow)/d2r).toFixed(4),'deg. Maximum inverse residual',max.toExponential(2),'rad');
}
const stars=JSON.parse(readFileSync('data/stars.json'));
const lines=JSON.parse(readFileSync('data/lines.json'));
const ids=new Set(stars.map(p=>p[0]));
assert.equal(stars.length,4989);
assert.equal(ids.size,stars.length);
for(const [hip,a,d,m,c] of stars){
  assert.ok(hip>0 && a>=0 && a<360 && d>=-90 && d<=90 && m<=6 && Number.isFinite(c));
  assert.ok(Lens.basis(a,d)(Lens.direction(a,d)).beta<1e-12);
}
for(const id of Object.values(lines).flat(2))assert.ok(ids.has(id));
assert.equal(stars.find(p=>p[0]===32349)[5],'Sirius');
assert.ok(Lens.basis(0,0)(Lens.direction(359,0)).x>0);
console.log(stars.length,'HIP identifiers and',Object.keys(lines).length,'constellation figures verified');
