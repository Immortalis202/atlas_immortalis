import * as G from './geometry.js';
export const TYPES=['point','on','midpoint','line','ray','segment','circle','distance','angle','triangle','polygon','perpendicular','limiting','ultraparallel'];
export const LINE_TYPES=['line','ray','segment','perpendicular','limiting','ultraparallel'];
export const POINT_TYPES=['point','on','midpoint'];
export const empty=()=>({version:1,next:1,objects:[]});
export const clone=s=>JSON.parse(JSON.stringify(s));
export function add(s,type,props={}){const id='o'+s.next++;const o={id,type,name:props.name||id,...props};s.objects.push(o);return o;}
export function resolve(state){
 const results=new Map(),byId=new Map(state.objects.map(o=>[o.id,o]));
 function get(id){if(results.has(id))return results.get(id);const o=byId.get(id);if(!o)return {error:'Missing input'};
  let result;try{
   const refs=(o.refs||[]).map(id=>{const r=get(id);if(r.error)throw Error('An input is undefined.');return r;});
   const pts=refs.map(r=>r.point);
   if(o.type==='point')result={point:{x:o.x,y:o.y}};
   else if(o.type==='on'){const host=refs[0];let p;if(host.circle)p={x:host.circle.x+host.circle.r*Math.cos(o.t),y:host.circle.y+host.circle.r*Math.sin(o.t)};else {let t=o.t;if(host.a&&host.b){const u=G.param(host.line,host.a),v=G.param(host.line,host.b);if(host.kind==='segment')t=Math.max(Math.min(u,v),Math.min(Math.max(u,v),t));if(host.kind==='ray')t=v>u?Math.max(u,t):Math.min(u,t);}p=G.at(host.line,t);}if(!G.validPoint(p))throw Error('Point lies outside the upper half-plane.');result={point:p};}
   else if(o.type==='midpoint')result={point:G.midpoint(...pts)};
   else if(['line','ray','segment'].includes(o.type))result={line:G.geodesic(...pts),kind:o.type,a:pts[0],b:pts[1]};
   else if(o.type==='circle')result={circle:G.circle(...pts)};
   else if(o.type==='distance')result={measurement:G.distance(...pts)};
   else if(o.type==='angle')result={measurement:G.angle(...pts)};
   else if(o.type==='triangle')result={stats:G.triangle(...pts),vertices:pts};
   else if(o.type==='polygon')result={stats:G.polygon(pts),vertices:pts};
   else if(o.type==='perpendicular')result={...G.perpendicular(refs[0].line,pts[1]),kind:'line'};
   else if(o.type==='limiting')result={line:G.limiting(refs[0].line,pts[1],o.branch),kind:'line'};
   else if(o.type==='ultraparallel')result={...G.ultraparallel(refs[0].line,pts[1]),kind:'line'};
   if(result?.point&&!G.validPoint(result.point))throw Error('Undefined point.');
  }catch(e){result={error:e.message};}results.set(id,result);return result;
 }for(const o of state.objects)get(o.id);return results;
}
export function curves(o,r,bounds){
 if(!r||r.error)return [];
 if(r.line)return [G.samples(r.line,r.kind,r.a,r.b,bounds)];
 if(r.circle)return [G.circleSamples(r.circle)];
 if(r.vertices)return r.vertices.map((p,i)=>{const q=r.vertices[(i+1)%r.vertices.length];return G.samples(G.geodesic(p,q),'segment',p,q,bounds);});
 if(o.type==='angle'&&r){return [];}
 return [];
}
export function cascade(state,id){const doomed=new Set([id]);let changed=true;while(changed){changed=false;for(const o of state.objects)if(!doomed.has(o.id)&&(o.refs||[]).some(r=>doomed.has(r))){doomed.add(o.id);changed=true;}}state.objects=state.objects.filter(o=>!doomed.has(o.id));return doomed.size;}
export function validate(data){
 if(!data||data.version!==1||!Number.isSafeInteger(data.next)||data.next<1||!Array.isArray(data.objects)||data.objects.length>2000)throw Error('Unsupported or invalid construction file.');
 const ids=new Map();let highest=0;
 for(const o of data.objects){if(!o||!/^o[1-9]\d*$/.test(o.id)||ids.has(o.id)||!TYPES.includes(o.type)||typeof o.name!=='string'||o.name.length>100)throw Error('Invalid object or duplicate ID.');ids.set(o.id,o);highest=Math.max(highest,Number(o.id.slice(1)));if(o.type==='point'&&!G.validPoint(o))throw Error('Invalid point coordinates.');if(o.type==='on'&&!Number.isFinite(o.t))throw Error('Invalid constraint parameter.');if(o.type==='limiting'&&![0,1].includes(o.branch))throw Error('Invalid limiting-parallel branch.');}
 if(data.next<=highest)throw Error('ID counter would collide with existing objects.');
 const seen=new Set(),active=new Set();
 function visit(o){if(active.has(o.id))throw Error('Construction contains a dependency cycle.');if(seen.has(o.id))return;active.add(o.id);
  const refs=o.refs||[];if(!Array.isArray(refs)||refs.some(id=>!ids.has(id)))throw Error('Dangling object reference.');
  const count=o.type==='point'?0:o.type==='on'?1:['angle','triangle'].includes(o.type)?3:o.type==='polygon'?null:2;
  if((count!==null&&refs.length!==count)||(o.type==='polygon'&&refs.length<3))throw Error('Invalid number of inputs.');
  refs.forEach((id,i)=>{const input=ids.get(id);const expectsLine=['perpendicular','limiting','ultraparallel'].includes(o.type)&&i===0;const expectsHost=o.type==='on';if(expectsLine&&!LINE_TYPES.includes(input.type))throw Error('Expected geodesic input.');if(expectsHost&&!LINE_TYPES.includes(input.type)&&input.type!=='circle')throw Error('Expected curve constraint.');if(!expectsLine&&!expectsHost&&!POINT_TYPES.includes(input.type))throw Error('Expected point input.');visit(input);});active.delete(o.id);seen.add(o.id);
 }data.objects.forEach(visit);return clone(data);
}
export class History {
 constructor(state=empty()){this.state=state;this.past=[];this.future=[];}
 commit(before){if(JSON.stringify(before)===JSON.stringify(this.state))return;this.past.push(clone(before));if(this.past.length>80)this.past.shift();this.future=[];}
 undo(){if(!this.past.length)return false;this.future.push(clone(this.state));this.state=this.past.pop();return true;}
 redo(){if(!this.future.length)return false;this.past.push(clone(this.state));this.state=this.future.pop();return true;}
}
export function demo(){const s=empty();const a=add(s,'point',{x:-.65,y:1.55,name:'A'}),b=add(s,'point',{x:1.05,y:1.6,name:'B'}),c=add(s,'point',{x:.12,y:3.7,name:'C'});add(s,'triangle',{refs:[a.id,b.id,c.id],name:'Triangle ABC'});return s;}

