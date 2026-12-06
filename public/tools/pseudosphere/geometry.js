// Pure half-plane geometry. All coordinates are lifted, never reduced modulo 2π.
export const TAU = 2 * Math.PI, RIM = 1, CUTOFF = 12;
export const dot = (a,b) => -a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const add=(a,b,s=1)=>a.map((v,i)=>v+s*b[i]);
const scale=(a,s)=>a.map(v=>v*s);
export const H=p=>[(p.x*p.x+p.y*p.y+1)/(2*p.y),p.x/p.y,(p.x*p.x+p.y*p.y-1)/(2*p.y)];
export const hp=a=>({x:a[1]/(a[0]-a[2]),y:1/(a[0]-a[2])});
const cross=(a,b)=>[-(a[1]*b[2]-a[2]*b[1]),a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>scale(a,1/Math.sqrt(Math.abs(dot(a,a))));
export const validPoint=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.y>0&&Math.abs(p.x)<1e5&&p.y<1e5;
export const distance=(a,b)=>2*Math.asinh(Math.hypot(a.x-b.x,a.y-b.y)/(2*Math.sqrt(a.y*b.y)));
export function geodesic(a,b) {
  if(!validPoint(a)||!validPoint(b)||distance(a,b)<1e-7) throw Error('Two distinct points are required.');
  if(Math.abs(a.x-b.x)<1e-9) return {vertical:true,x:(a.x+b.x)/2};
  const c=(b.x*b.x+b.y*b.y-a.x*a.x-a.y*a.y)/(2*(b.x-a.x));
  return {vertical:false,c,r:Math.hypot(a.x-c,a.y)};
}
export function normal(g) { return g.vertical ? unit([g.x,1,g.x]) : unit([(1+g.c*g.c-g.r*g.r)/2,g.c,(-1+g.c*g.c-g.r*g.r)/2]); }
function fromNormal(n) {
  const k=n[0]-n[2];
  if(Math.abs(k)<1e-9) return {vertical:true,x:n[0]/n[1]};
  const c=n[1]/k, r2=c*c-(n[0]+n[2])/k;
  if(r2<=0) throw Error('Undefined geodesic.');
  return {vertical:false,c,r:Math.sqrt(r2)};
}
export function midpoint(a,b) {return hp(unit(add(H(a),H(b))));}
export function project(p,g) { const P=H(p), n=normal(g); return hp(unit(add(P,n,-dot(P,n)))); }
export function perpendicular(g,p) {const n=normal(g),P=H(p);return {line:fromNormal(unit(cross(P,n))),foot:project(p,g)};}
export function ultraparallel(g,p) {
  const P=H(p),n=normal(g),s=dot(P,n);
  if(Math.abs(s)<1e-7) throw Error('Choose a point off the source line.');
  return {line:fromNormal(unit(add(n,P,s))),foot:project(p,g),common:perpendicular(g,p).line};
}
export const ideals=g=>g.vertical?[g.x,Infinity]:[g.c-g.r,g.c+g.r];
export function limiting(g,p,branch) {
  if(distance(p,project(p,g))<1e-7) throw Error('Choose a point off the source line.');
  const e=ideals(g)[branch];
  if(!Number.isFinite(e)||Math.abs(p.x-e)<1e-9)return {vertical:true,x:p.x};
  const c=(p.x*p.x+p.y*p.y-e*e)/(2*(p.x-e));
  return {vertical:false,c,r:Math.abs(c-e)};
}
export function tangent(a,b) {
  const g=geodesic(a,b);
  if(g.vertical)return {x:0,y:Math.sign(b.y-a.y)};
  const s=Math.sign(b.x-a.x),r=g.r;
  return {x:s*a.y/r,y:-s*(a.x-g.c)/r};
}
export function angle(a,b,c) {const u=tangent(b,a),v=tangent(b,c);return Math.acos(Math.max(-1,Math.min(1,u.x*v.x+u.y*v.y)));}
export function triangle(a,b,c){
  const sides=[distance(b,c),distance(c,a),distance(a,b)],angles=[angle(b,a,c),angle(a,b,c),angle(a,c,b)];
  const area=Math.PI-angles.reduce((s,v)=>s+v,0);
  if(area<1e-8)throw Error('Triangle vertices must be noncollinear.');
  return {sides,angles,area,perimeter:sides.reduce((s,v)=>s+v,0)};
}
export function circle(a,b) {const r=distance(a,b);if(r<1e-7)throw Error('Circle needs a positive radius.');return {x:a.x,y:a.y*Math.cosh(r),r:a.y*Math.sinh(r),radius:r};}
export function param(g,p){return g.vertical?Math.log(p.y):Math.atan2(p.y,p.x-g.c);}
export function at(g,t){return g.vertical?{x:g.x,y:Math.exp(t)}:{x:g.c+g.r*Math.cos(t),y:g.r*Math.sin(t)};}
export function samples(g,kind='line',a=null,b=null,bounds={minY:.02,maxY:100}) {
  let lo=g.vertical?Math.log(bounds.minY):1e-6,hi=g.vertical?Math.log(bounds.maxY):Math.PI-1e-6;
  if(a&&b){const u=param(g,a),v=param(g,b);if(kind==='segment'){lo=Math.min(u,v);hi=Math.max(u,v);}if(kind==='ray'){if(v>u)lo=u;else hi=u;}}
  if(lo>=hi)return [];
  const ts=[lo,hi];
  for(const y of [RIM,CUTOFF]){if(g.vertical){const t=Math.log(y);if(t>lo&&t<hi)ts.push(t);}else if(y<g.r){for(const t of [Math.asin(y/g.r),Math.PI-Math.asin(y/g.r)])if(t>lo&&t<hi)ts.push(t);}}
  ts.sort((a,b)=>a-b);
  const out=[];
  for(let k=0;k<ts.length-1;k++){
    const u=ts[k],v=ts[k+1],pa=at(g,u),pb=at(g,v);
    const n=Math.min(16000,Math.max(8,Math.ceil(Math.abs(v-u)*90),Math.ceil(Math.abs(pa.x-pb.x)/.045)));
    for(let i=0;i<n;i++)out.push(at(g,u+(v-u)*i/n));
  }out.push(at(g,hi));return out;
}
export function circleSamples(c){const n=Math.min(16000,Math.max(180,Math.ceil(TAU*c.r/.045)));return Array.from({length:n+1},(_,i)=>({x:c.x+c.r*Math.cos(TAU*i/n),y:c.y+c.r*Math.sin(TAU*i/n)}));}
export function clipSurface(points) {
  const parts=[];let part=[];
  for(let i=0;i<points.length;i++){
    const p=points[i],inside=p.y>=RIM-1e-9&&p.y<=CUTOFF+1e-9;
    if(i){const a=points[i-1];const cuts=[0,1];for(const y of [RIM,CUTOFF]){const t=(y-a.y)/(p.y-a.y);if(t>0&&t<1)cuts.push(t);}cuts.sort((a,b)=>a-b);
      for(let j=0;j<cuts.length-1;j++){const u=cuts[j],v=cuts[j+1],m=a.y+(p.y-a.y)*(u+v)/2;
        if(m>=RIM&&m<=CUTOFF){const lerp=t=>({x:a.x+(p.x-a.x)*t,y:a.y+(p.y-a.y)*t});if(!part.length)part.push(lerp(u));part.push(lerp(v));}else if(part.length){parts.push(part);part=[];}}
    }else if(inside)part.push(p);
  }if(part.length>1)parts.push(part);return parts;
}
export function embed(p){return [Math.cos(p.x)/p.y,Math.sin(p.x)/p.y,Math.acosh(p.y)-Math.sqrt(p.y*p.y-1)/p.y];}
export const nearestLift=(azimuth,reference)=>azimuth+TAU*Math.round((reference-azimuth)/TAU);
export function inversePick(v,reference=0){return {x:nearestLift(Math.atan2(v[1],v[0]),reference),y:1/Math.hypot(v[0],v[1])};}
export const classification=p=>p.y<RIM?'below rim · map only':p.y>CUTOFF?'above cutoff · map only':'on displayed surface';
// Area is reported only for simple polygons. Klein coordinates turn geodesic edges into chords.
export function polygon(points){
  if(points.length<3)throw Error('A polygon needs at least three vertices.');
  const k=points.map(p=>{const h=H(p);return{x:h[1]/h[0],y:h[2]/h[0]};});
  const orient=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
  for(let i=0;i<k.length;i++)for(let j=i+1;j<k.length;j++){
    if(j===i+1||(i===0&&j===k.length-1))continue;
    const a=k[i],b=k[(i+1)%k.length],c=k[j],d=k[(j+1)%k.length];
    if(orient(a,b,c)*orient(a,b,d)<=0&&orient(c,d,a)*orient(c,d,b)<=0)throw Error('Polygon must be simple with distinct vertices.');
  }
  const signed=k.reduce((s,p,i)=>s+p.x*k[(i+1)%k.length].y-p.y*k[(i+1)%k.length].x,0), sign=Math.sign(signed);
  if(Math.abs(signed)<1e-10)throw Error('Polygon has zero area.');
  let sum=0;for(let i=0;i<k.length;i++){const prev=(i+k.length-1)%k.length,next=(i+1)%k.length;let a=angle(points[prev],points[i],points[next]);if(sign*orient(k[prev],k[i],k[next])<0)a=TAU-a;sum+=a;}
  const area=(points.length-2)*Math.PI-sum;if(area<1e-8)throw Error('Polygon has zero area.');return {area,perimeter:points.reduce((s,p,i)=>s+distance(p,points[(i+1)%points.length]),0)};
}

