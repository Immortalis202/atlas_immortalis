import assert from 'node:assert/strict';
import * as G from './geometry.js';
import * as S from './state.js';
let checks=0;
function close(a,b,tol=1e-7){assert.ok(Math.abs(a-b)<tol,`${a} ≠ ${b}`);checks++;}
function on(p,g){return g.vertical?Math.abs(p.x-g.x):Math.abs(Math.hypot(p.x-g.c,p.y)-g.r);}
for(const p of [{x:.7,y:2},{x:-2.2,y:4.7},{x:7.8,y:1.04}]){
 const q=G.embed(p),q2=G.embed({x:p.x+G.TAU,y:p.y});q.forEach((v,i)=>close(v,q2[i]));const picked=G.inversePick(q,p.x);close(picked.x,p.x);close(picked.y,p.y);
 const h=1e-5,dx=G.embed({x:p.x+h,y:p.y}).map((v,i)=>(v-q[i])/h),dy=G.embed({x:p.x,y:p.y+h}).map((v,i)=>(v-q[i])/h);
 close(dx.reduce((s,v)=>s+v*v,0),1/(p.y*p.y),1e-5);close(dy.reduce((s,v)=>s+v*v,0),1/(p.y*p.y),2e-4);close(dx.reduce((s,v,i)=>s+v*dy[i],0),0,1e-5);
}
close(G.distance({x:1,y:2},{x:1,y:7}),Math.log(7/2));
const cases=[[{x:0,y:2},{x:0,y:5},{x:2,y:3}],[{x:-1,y:2},{x:3,y:3},{x:-2,y:5}],[{x:-1,y:1.4},{x:1,y:1.4},{x:.3,y:3}]];
for(const [a,b,p] of cases){const g=G.geodesic(a,b),m=G.midpoint(a,b);close(G.distance(a,m),G.distance(m,b));close(on(m,g),0);const perp=G.perpendicular(g,p),ultra=G.ultraparallel(g,p);close(on(perp.foot,g),0);close(on(p,perp.line),0);close(on(p,ultra.line),0);close(G.dot(G.normal(g),G.normal(perp.line)),0);close(G.dot(G.normal(ultra.line),G.normal(ultra.common)),0);assert.ok(Math.abs(G.dot(G.normal(g),G.normal(ultra.line)))>1);checks++;
 for(let branch=0;branch<2;branch++){const line=G.limiting(g,p,branch),e=G.ideals(g)[branch];assert.ok(G.ideals(line).some(v=>v===e||Math.abs(v-e)<1e-7));close(on(p,line),0);}
 const through=G.perpendicular(g,a);close(G.dot(G.normal(g),G.normal(through.line)),0);
 assert.throws(()=>G.ultraparallel(g,a));assert.throws(()=>G.limiting(g,a,0));checks+=2;
}
const a={x:0,y:2},b={x:1,y:3},c=G.circle(a,b);for(const p of G.circleSamples(c).filter((_,i)=>i%20===0))close(G.distance(a,p),c.radius);
const tri=G.triangle({x:-1,y:2},{x:1,y:2},{x:0,y:4});close(tri.area,Math.PI-tri.angles.reduce((s,v)=>s+v,0));assert.ok(tri.area>0);
close(G.polygon([{x:-1,y:2},{x:1,y:2},{x:0,y:4}]).area,tri.area);
assert.throws(()=>G.polygon([{x:-1,y:2},{x:1,y:4},{x:1,y:2},{x:-1,y:4}]));checks++;
const winding=G.samples({vertical:false,c:0,r:20});const parts=G.clipSurface(winding);assert.equal(parts.length,2);for(const part of parts)for(const p of part)assert.ok(p.y>=1-1e-8&&p.y<=12+1e-8);checks++;
assert.equal(G.clipSurface(G.samples({vertical:true,x:0},'segment',{x:0,y:.5},{x:0,y:3}))[0][0].y,1);checks++;
const seam=G.inversePick(G.embed({x:Math.PI+.04,y:2}),Math.PI-.02);close(seam.x,Math.PI+.04);
assert.match(G.classification({y:.8}),/below rim/);assert.match(G.classification({y:13}),/above cutoff/);checks+=2;
let state=S.empty();const p=S.add(state,'point',{x:0,y:2,name:'A'}),q=S.add(state,'point',{x:1,y:3,name:'B'}),l=S.add(state,'line',{refs:[p.id,q.id]}),m=S.add(state,'midpoint',{refs:[p.id,q.id]}),u=S.add(state,'ultraparallel',{refs:[l.id,m.id]});
let res=S.resolve(state);assert.match(res.get(u.id).error,/off the source/);q.x=0;assert.ok(!S.resolve(state).get(l.id).error);q.y=2;assert.ok(S.resolve(state).get(l.id).error);q.x=1;q.y=3;assert.ok(!S.resolve(state).get(l.id).error);checks+=4;
const restored=S.validate(JSON.parse(JSON.stringify(state)));assert.deepEqual(restored,state);checks++;
const broken=S.clone(state);broken.objects[2].refs[0]='o999';assert.throws(()=>S.validate(broken),/Dangling/);checks++;
const cycle=S.empty();S.add(cycle,'on',{refs:['o2'],t:1});S.add(cycle,'line',{refs:['o1','o1']});assert.throws(()=>S.validate(cycle),/cycle/);checks++;
const unknown=S.clone(state);unknown.objects[0].type='alien';assert.throws(()=>S.validate(unknown));const badCoord=S.clone(state);badCoord.objects[0].y=0;assert.throws(()=>S.validate(badCoord));checks+=2;
const history=new S.History(S.clone(state)),before=S.clone(history.state);assert.equal(S.cascade(history.state,p.id),4);history.commit(before);assert.equal(history.state.objects.length,1);history.undo();assert.deepEqual(history.state,before);history.redo();assert.equal(history.state.objects.length,1);checks+=3;
const shapeOnly=S.clone(state);S.cascade(shapeOnly,l.id);assert.ok(shapeOnly.objects.some(o=>o.id===p.id));assert.ok(shapeOnly.objects.some(o=>o.id===q.id));checks++;
const constraints=S.empty();const ca=S.add(constraints,'point',{x:0,y:1}),cb=S.add(constraints,'point',{x:0,y:4}),segment=S.add(constraints,'segment',{refs:[ca.id,cb.id]}),cp=S.add(constraints,'on',{refs:[segment.id],t:Math.log(9)});close(S.resolve(constraints).get(cp.id).point.y,4);cb.y=6;close(S.resolve(constraints).get(cp.id).point.y,6);
console.log(`Passed ${checks} geometry and graph assertions, plus surface clipping bounds.`);

