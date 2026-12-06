// Dini's surface, Y-up. u is azimuth; t = acosh(y) in the pseudosphere at s=0.
export const DEFAULT_DINI=Object.freeze({a:1,bTarget:.25,turns:2,tMin:.02,tMax:Math.acosh(12),full:false});
export const clampProgress=s=>Math.max(0,Math.min(1,s));
export function diniParameters(options=DEFAULT_DINI,progress=0){
 const s=clampProgress(progress),{a,bTarget,turns,tMin,tMax,full}={...DEFAULT_DINI,...options};
 const b=s*bTarget,sweep=2*Math.PI*(1+s*(turns-1));
 return {s,a,b,bTarget,targetTurns:turns,turns:sweep/(2*Math.PI),sweep,tMin,tMax,full,pitch:2*Math.PI*b,curvature:-1/(a*a+b*b)};
}
export function diniPoint(u,t,a=1,b=0){const sech=1/Math.cosh(t);return [a*sech*Math.cos(u),a*(t-Math.tanh(t))+b*u,a*sech*Math.sin(u)];}
export function diniNormal(u,t,a=1,b=0){
 const sech=1/Math.cosh(t),h=Math.tanh(t),du=[-a*sech*Math.sin(u),b,a*sech*Math.cos(u)],dt=[-a*sech*h*Math.cos(u),a*h*h,-a*sech*h*Math.sin(u)];
 const n=[du[1]*dt[2]-du[2]*dt[1],du[2]*dt[0]-du[0]*dt[2],du[0]*dt[1]-du[1]*dt[0]],length=Math.hypot(...n);
 return n.map(v=>v/length);
}
export function diniSample(q,v,params,half=1){return diniPoint((q-.5)*params.sweep,half*(params.tMin+v*(params.tMax-params.tMin)),params.a,params.b);}
// A fixed tractrix profile is moved by the same rotation and screw translation on both halves.
export function diniGeneratorPose(q,params){const u=(clampProgress(q)-.5)*params.sweep;return {u,rotationY:-u,height:params.b*u,scale:params.a};}
export function advanceDiniProgress(value,direction,dt,rate=0.1){
 const next=clampProgress(value+direction*Math.max(0,dt)*rate);
 // A zero-delta first frame at an endpoint must not immediately stop playback.
 return {value:next,finished:dt>0&&(direction>0?next>=1:next<=0)};
}
export function diniEnvelope(options=DEFAULT_DINI){
 const p={...DEFAULT_DINI,...options},low=p.a*(p.tMin-Math.tanh(p.tMin)),high=p.a*(p.tMax-Math.tanh(p.tMax)),rise=Math.abs(p.bTarget)*Math.PI*p.turns;
 return p.full?{center:[0,0,0],radius:p.a,halfHeight:high+rise}:{center:[0,(low+high)/2,0],radius:p.a,halfHeight:(high-low)/2+rise};
}
