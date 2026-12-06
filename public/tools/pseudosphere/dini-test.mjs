import assert from 'node:assert/strict';
import {embed,TAU} from './geometry.js';
import {DEFAULT_DINI,diniParameters,diniPoint,diniNormal,diniSample,diniEnvelope,diniGeneratorPose,advanceDiniProgress} from './dini-math.js';
let checks=0;
function close(a,b,tol=1e-8){assert.ok(Math.abs(a-b)<tol,`${a} ≠ ${b}`);checks++;}
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),sub=(a,b)=>a.map((v,i)=>v-b[i]),scale=(a,s)=>a.map(v=>v*s);
for(const u of [-5,-Math.PI,0,1.3,Math.PI,9])for(const t of [.02,.2,1.4,DEFAULT_DINI.tMax]){
 const p=diniPoint(u,t),e=embed({x:u,y:Math.cosh(t)});close(p[0],e[0]);close(p[1],e[2]);close(p[2],e[1]);
}
for(const a of [.5,1,2])for(const b of [-.6,-.25,0,.25,.6])for(const u of [-3,.7,4])for(const t of [-1.3,1.3]){
 const p=diniPoint(u,t,a,b),q=diniPoint(u+TAU,t,a,b);close(p[0],q[0]);close(q[1]-p[1],TAU*b);close(p[2],q[2]);
 const n=diniNormal(u,t,a,b),h=1e-4,pu=diniPoint(u+h,t,a,b),mu=diniPoint(u-h,t,a,b),pt=diniPoint(u,t+h,a,b),mt=diniPoint(u,t-h,a,b),du=scale(sub(pu,mu),1/(2*h)),dt=scale(sub(pt,mt),1/(2*h));
 close(Math.hypot(...n),1);close(dot(n,du),0,1e-7);close(dot(n,dt),0,1e-7);
 const duu=scale(pu.map((v,i)=>v+mu[i]-2*p[i]),1/(h*h)),dtt=scale(pt.map((v,i)=>v+mt[i]-2*p[i]),1/(h*h));
 const pp=diniPoint(u+h,t+h,a,b),pm=diniPoint(u+h,t-h,a,b),mp=diniPoint(u-h,t+h,a,b),mm=diniPoint(u-h,t-h,a,b),dut=pp.map((v,i)=>(v-pm[i]-mp[i]+mm[i])/(4*h*h));
 const E=dot(du,du),F=dot(du,dt),G=dot(dt,dt),L=dot(n,duu),M=dot(n,dut),N=dot(n,dtt),K=(L*N-M*M)/(E*G-F*F);close(K,-1/(a*a+b*b),1e-5);
}
for(const options of [DEFAULT_DINI,{a:.5,bTarget:-.6,turns:3,tMax:4},{a:2,bTarget:.6,turns:1,tMax:1.5}]){
 const start=diniParameters(options,0),end=diniParameters(options,1);close(start.b,0);close(start.turns,1);close(start.sweep,TAU);close(end.b,options.bTarget);close(end.turns,options.turns);
 const envelope=diniEnvelope(options);
 for(const s of [0,.25,.5,.75,1]){
  const p=diniParameters(options,s);close(p.pitch,TAU*p.b);close(p.curvature,-1/(p.a*p.a+p.b*p.b));close(p.turns,1+s*(options.turns-1));
  for(const q of [0,.2,.5,.8,1])for(const v of [0,.3,1]){const point=diniSample(q,v,p),normal=diniNormal((q-.5)*p.sweep,p.tMin+v*(p.tMax-p.tMin),p.a,p.b);assert.ok(point.every(Number.isFinite)&&normal.every(Number.isFinite));assert.ok(Math.hypot(point[0],point[2])<=envelope.radius+1e-8);assert.ok(Math.abs(point[1]-envelope.center[1])<=envelope.halfHeight+1e-8);checks+=3;}
 }
}
close(diniParameters(DEFAULT_DINI,-3).s,0);close(diniParameters(DEFAULT_DINI,4).s,1);
// Full mode uses signed tractrix parameters, sharing the same helical rim bu.
// Mirroring the whole upper patch would incorrectly reverse that screw term.
for(const a of [.5,1,2])for(const bTarget of [-.6,0,.6]){
 const options={...DEFAULT_DINI,a,bTarget,turns:3,full:true},bounds=diniEnvelope(options);
 close(bounds.center[1],0);
 for(const s of [0,.5,1]){
  const p=diniParameters(options,s);assert.equal(p.full,true);checks++;
  for(const q of [0,.25,.5,.75,1])for(const v of [0,.5,1]){
   const upper=diniSample(q,v,p),lower=diniSample(q,v,p,-1),u=(q-.5)*p.sweep;
   close(upper[0],lower[0]);close(upper[2],lower[2]);close(upper[1]+lower[1],2*p.b*u);
   for(const point of [upper,lower]){assert.ok(point.every(Number.isFinite));assert.ok(Math.abs(point[1])<=bounds.halfHeight+1e-8);checks+=2;}
  }
 }
}
// The moving curve uses one local planar tractrix, rotated and translated as a screw motion.
for(const a of [.5,1,2])for(const bTarget of [-.6,0,.6])for(const s of [0,.5,1]){
 const p=diniParameters({...DEFAULT_DINI,a,bTarget,turns:3,full:true},s);
 for(const q of [0,.2,.65,1]){
  const pose=diniGeneratorPose(q,p);close(pose.u/p.sweep+.5,q);close(pose.height,p.b*pose.u);
  for(const half of [1,-1])for(const v of [0,.2,.7,1]){
   const t=half*(p.tMin+v*(p.tMax-p.tMin)),local=diniPoint(0,t),theta=pose.rotationY,transformed=[pose.scale*local[0]*Math.cos(theta),pose.scale*local[1]+pose.height,-pose.scale*local[0]*Math.sin(theta)],expected=diniSample(q,v,p,half);
   expected.forEach((value,i)=>close(transformed[i],value));
  }
 }
}
// Playback must survive its zero-delta first frame at either starting endpoint.
assert.deepEqual(advanceDiniProgress(0,1,0),{value:0,finished:false});
assert.deepEqual(advanceDiniProgress(1,-1,0),{value:1,finished:false});
assert.equal(advanceDiniProgress(0,1,.1).finished,false);
assert.equal(advanceDiniProgress(1,-1,.1).finished,false);
assert.deepEqual(advanceDiniProgress(.99,1,1),{value:1,finished:true});
assert.deepEqual(advanceDiniProgress(.01,-1,1),{value:0,finished:true});
assert.deepEqual(advanceDiniProgress(.4,1,-1),{value:.4,finished:false});checks+=7;
console.log(`Passed ${checks} Dini geometry assertions (embedding, pitch, curvature, normals, envelope, generator screw motion, and playback endpoints).`);
