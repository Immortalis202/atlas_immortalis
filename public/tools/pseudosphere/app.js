import {setupDini} from './dini.js?v=generator-1';
import * as G from './geometry.js';
import * as S from './state.js';
import {Surface} from './surface.js';
const $=id=>document.getElementById(id),KEY='atlas.pseudosphere.v1';
const toolDefs=[['select','↖','Select / move'],['point','•','Point'],['on','⊙','Point on object'],['line','↔','Line'],['ray','↗','Ray'],['segment','╱','Segment'],['circle','○','Circle'],['midpoint','⋅','Midpoint'],['distance','↔','Distance'],['angle','∠','Angle'],['triangle','△','Triangle'],['polygon','⬡','Polygon'],['perpendicular','⊥','Perpendicular'],['limiting','⌁','Limiting parallels'],['ultraparallel','≋','Ultraparallel']];
const icons=Object.fromEntries(toolDefs.map(([id,icon])=>[id,icon]));
let initial=S.demo(),storageError='';try{const saved=localStorage.getItem(KEY);if(saved)initial=S.validate(JSON.parse(saved));}catch(e){storageError='Saved construction could not be restored; the example is shown.';}
const history=new S.History(initial);let tool='select',selected=initial.objects.find(o=>o.type==='triangle')?.id||null,stage=[],transaction=null,results,curveMap=new Map(),hitCurves=[],dragBefore=null,surface;
let view={x:.2,y:3.2,scale:65};const canvas=$('map'),ctx=canvas.getContext('2d');let W=0,H=0,dpr=1,mapDown=null;
const f=(n,d=3)=>Number.isFinite(n)?Number(n.toFixed(d)).toString():'—',degrees=n=>f(n*180/Math.PI,2)+'°';
function notice(s){$('notice').textContent=s;}
function save(){try{localStorage.setItem(KEY,JSON.stringify(history.state));$('save-status').textContent='Saved locally';}catch{$('save-status').textContent='Export to save';}}
function state(){return history.state;}
function snapshot(){return S.clone(state());}
function commit(before){history.commit(before);save();refresh();}
function begin(){if(!transaction)transaction=snapshot();}
function cancel(){if(transaction)history.state=transaction;transaction=null;stage=[];refresh();}
function chooseTool(id){cancel();tool=id;notice('');refresh();}
function pointName(){const used=new Set(state().objects.map(o=>o.name));for(let i=0;i<26;i++){const name=String.fromCharCode(65+i);if(!used.has(name))return name;}for(let n=1;;n++)if(!used.has('P'+n))return 'P'+n;}
function newPoint(p){return S.add(state(),'point',{...p,name:pointName()});}
function finishAction(id){selected=id;const before=transaction;transaction=null;stage=[];commit(before);}
function construct(type,refs,extra={}){return S.add(state(),type,{refs:[...refs],name:toolDefs.find(t=>t[0]===type)?.[2]||type,...extra});}
function click(id,p){
 notice('');const obj=state().objects.find(o=>o.id===id);
 if(tool==='select'){selected=id;refresh();return;}
 if(tool==='point'){if(!p||!G.validPoint(p))return notice('Place points in the upper half-plane, y > 0.');const before=snapshot(),o=newPoint(p);selected=o.id;commit(before);return;}
 begin();
 const hostFirst=['perpendicular','limiting','ultraparallel','on'].includes(tool)&&!stage.length;
 if(hostFirst){if(!obj||!(S.LINE_TYPES.includes(obj.type)||(tool==='on'&&obj.type==='circle'))){notice('Select a geodesic'+(tool==='on'?' or circle':'')+' first, in the map or object list.');return;}if(results.get(id)?.error)return notice('That input is currently undefined.');stage.push(id);selected=id;refresh();return;}
 if(tool==='on'){
  if(!p)return notice('Click where the constrained point should lie.');const host=results.get(stage[0]);const t=host.circle?Math.atan2(p.y-host.circle.y,p.x-host.circle.x):G.param(host.line,G.project(p,host.line));const o=construct('on',stage,{t,name:pointName()});const r=S.resolve(state()).get(o.id);if(r.error){state().objects.pop();return notice(r.error);}finishAction(o.id);return;
 }
 let input=obj&&S.POINT_TYPES.includes(obj.type)?obj:null;
 if(!input){if(!p||!G.validPoint(p))return notice('Select an existing point, or click empty upper-half-plane space.');input=newPoint(p);}
 if(stage.includes(input.id)){if(tool==='polygon'&&stage.length>=3&&stage[0]===input.id)return finishPolygon();notice('Choose a different point.');refresh();return;}
 if(results.get(input.id)?.error)return notice('That point is currently undefined.');
 stage.push(input.id);selected=input.id;
 if(tool==='polygon'){refresh();return;}
 const count=['angle','triangle'].includes(tool)?3:2;
 if(stage.length<count){refresh();return;}
 const created=tool==='limiting'?[construct(tool,stage,{branch:0,name:'Limiting parallel 1'}),construct(tool,stage,{branch:1,name:'Limiting parallel 2'})]:[construct(tool,stage)];
 const checked=S.resolve(state()),bad=created.map(o=>checked.get(o.id)).find(r=>r.error);
 if(bad){const msg=bad.error;cancel();notice(msg);return;}
 finishAction(created[0].id);
}
function finishPolygon(){if(stage.length<3)return notice('Choose at least three vertices.');const o=construct('polygon',stage),r=S.resolve(state()).get(o.id);if(r.error){state().objects.pop();notice(r.error);refresh();return;}finishAction(o.id);}
function prompt(){if(tool==='select')return 'Select an object, or drag a free / constrained point.';if(tool==='point')return 'Place a point in either view. Its lift is shared.';if(tool==='on')return stage.length?'Click near the host curve to place a constrained point.':'Choose a geodesic or circle as the point’s host.';if(['perpendicular','limiting','ultraparallel'].includes(tool))return stage.length?'Choose or place '+(tool==='perpendicular'?'a point.':'an off-line point.'):'Choose the source geodesic in the map or object list.';if(tool==='polygon')return `${stage.length} vertices · choose the next point, then Finish or Enter.`;const n=['angle','triangle'].includes(tool)?3:2;return `${toolDefs.find(t=>t[0]===tool)[2]} · choose ${['first','second','third'][stage.length]} point (${stage.length+1}/${n})${tool==='angle'?' · vertex is the second point':''}.`;}
function refresh(){
 $('tool-select').value=tool;
 results=S.resolve(state());const bounds={minY:Math.min(.02,Math.max(.0005,view.y-H/(2*view.scale))),maxY:Math.max(20,view.y+H/(2*view.scale))*1.2};curveMap=new Map();for(const o of state().objects)curveMap.set(o.id,S.curves(o,results.get(o.id),bounds));
 $('prompt').textContent=prompt();$('finish').hidden=tool!=='polygon';$('finish').disabled=stage.length<3;$('cancel').disabled=!transaction;$('undo').disabled=!history.past.length&&!transaction;$('redo').disabled=!history.future.length;$('delete').disabled=!selected;$('object-count').textContent=state().objects.length;
 for(const b of $('tools').children){b.classList.toggle('active',b.dataset.tool===tool);b.setAttribute('aria-pressed',b.dataset.tool===tool?'true':'false');}
 renderList();renderInspector();drawMap();surface?.update(state().objects,results,curveMap,selected,stage);
}
function renderList(){const nodes=[];for(const o of state().objects){const r=results.get(o.id),b=document.createElement('button');b.type='button';b.className=[o.id===selected?'selected':'',stage.includes(o.id)?'staged':'',r.error?'undefined':''].join(' ');const icon=document.createElement('span');icon.className='object-icon';icon.textContent=icons[o.type]||'⋅';const label=document.createElement('span');label.textContent=o.name;const small=document.createElement('small');small.textContent=r.error?'Undefined · '+r.error:r.point?G.classification(r.point):o.type==='limiting'?'line · limiting parallel':o.type;label.append(small);b.append(icon,label);b.addEventListener('click',()=>click(o.id,r.point||null));nodes.push(b);}$('objects').replaceChildren(...nodes);}
function metric(parent,label,value){const d=document.createElement('div');d.className='metric';const k=document.createElement('span');k.textContent=label;const v=document.createElement('b');v.textContent=value;d.append(k,v);parent.append(d);}
function paragraph(parent,text){const p=document.createElement('p');p.textContent=text;parent.append(p);}
function renderInspector(){
 const el=$('selection');el.replaceChildren();const o=state().objects.find(o=>o.id===selected),r=o&&results.get(o.id);
 if(!o){const title=document.createElement('h2');title.textContent='Explore the surface';el.append(title);paragraph(el,'Choose an object to inspect its intrinsic geometry.');coordinateForm(el,null);return;}
 const title=document.createElement('h2');title.textContent=o.name;el.append(title);if(r.error){paragraph(el,r.error);paragraph(el,'Move the inputs to recover this dependent object.');return;}
 if(r.point){metric(el,'Lifted x',f(r.point.x,5));metric(el,'Height y',f(r.point.y,5));metric(el,'Turn',f(r.point.x/G.TAU,3));paragraph(el,G.classification(r.point));if(o.type==='point')coordinateForm(el,o);}
 if(r.line){const ends=G.ideals(r.line);metric(el,'Ideal endpoints',ends.map(v=>Number.isFinite(v)?f(v):'∞').join(', '));if(r.foot){metric(el,'Foot x, y',f(r.foot.x)+', '+f(r.foot.y));paragraph(el,'Gold marks the perpendicular foot on the source.');}if(o.type==='ultraparallel')paragraph(el,'Common perpendicular passes through the chosen point.');}
 if(r.circle)metric(el,'Hyperbolic radius',f(r.circle.radius));
 if(o.type==='distance')metric(el,'Intrinsic distance',f(r.measurement,5));
 if(o.type==='angle'){metric(el,'Angle at second point',degrees(r.measurement));paragraph(el,'Between the two geodesic tangents.');}
 if(r.stats){const names=(o.refs||[]).map(id=>state().objects.find(p=>p.id===id)?.name||id);if(r.stats.sides)r.stats.sides.forEach((s,i)=>metric(el,'Side '+names[(i+1)%3]+'–'+names[(i+2)%3],f(s)));if(r.stats.angles){r.stats.angles.forEach((a,i)=>metric(el,'Angle '+names[i],degrees(a)));metric(el,'Angle sum',degrees(r.stats.angles.reduce((s,a)=>s+a,0)));}metric(el,'Perimeter',f(r.stats.perimeter));metric(el,'Area · curvature −1',f(r.stats.area,5));paragraph(el,r.stats.angles?'Area = π − angle sum, in radians.':'Area from signed geodesic angle defect.');}
 const note=document.createElement('small');note.textContent='ID '+o.id+(o.refs?.length?' · inputs '+o.refs.map(id=>state().objects.find(a=>a.id===id)?.name).join(', '):' · independent point');el.append(note);
}
function coordinateForm(el,o){const form=document.createElement('form');form.className='coordinates';const label=document.createElement('p');label.textContent=o?'Edit coordinates':'Create a point by coordinates';form.append(label);for(const [key,value] of [['x',o?.x??0],['y',o?.y??2]]){const wrap=document.createElement('label');wrap.textContent=key+' ';const input=document.createElement('input');input.name=key;input.type='number';input.step='any';input.required=true;input.value=value;input.setAttribute('aria-label',key+' coordinate');wrap.append(input);form.append(wrap);}const b=document.createElement('button');b.textContent=o?'Apply coordinates':'Create point';form.append(b);form.addEventListener('submit',e=>{e.preventDefault();const p={x:Number(form.elements.x.value),y:Number(form.elements.y.value)};if(!G.validPoint(p))return notice('Use finite x and 0 < y < 100000; |x| < 100000.');if(o){cancel();const before=snapshot();Object.assign(state().objects.find(v=>v.id===o.id),p);commit(before);}else {cancel();const before=snapshot(),created=newPoint(p);selected=created.id;tool='select';commit(before);}});el.append(form);}
const toScreen=p=>({x:W/2+(p.x-view.x)*view.scale,y:H/2-(p.y-view.y)*view.scale});
const toWorld=(x,y)=>({x:view.x+(x-W/2)/view.scale,y:view.y-(y-H/2)/view.scale});
function path(points,close=false){ctx.beginPath();for(let i=0;i<points.length;i++){const p=toScreen(points[i]);if(i)ctx.lineTo(p.x,p.y);else ctx.moveTo(p.x,p.y);}if(close)ctx.closePath();}
function drawMap(){if(!W||!H)return;ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,W,H);ctx.fillStyle='#12232d';ctx.fillRect(0,0,W,H);const zero=toScreen({x:0,y:0}).y,rim=toScreen({x:0,y:1}).y,cut=toScreen({x:0,y:12}).y;
 ctx.fillStyle='#282a30';ctx.fillRect(0,rim,W,Math.max(0,zero-rim));ctx.fillStyle='#10171e';ctx.fillRect(0,Math.max(0,zero),W,H);
 const tick=10**Math.floor(Math.log10(80/view.scale)),step=tick*(80/view.scale/tick>5?5:80/view.scale/tick>2?2:1),left=toWorld(0,0).x,right=toWorld(W,0).x,top=toWorld(0,0).y,bottom=Math.max(0,toWorld(0,H).y);
 ctx.font='10px system-ui';ctx.textBaseline='top';ctx.lineWidth=1;
 for(let x=Math.ceil(left/step)*step;x<right;x+=step){const q=toScreen({x,y:0});ctx.strokeStyle=Math.abs(x)<step*.001?'#466b73':'#243b46';ctx.setLineDash(Math.abs(x)<step*.001?[3,5]:[]);ctx.beginPath();ctx.moveTo(q.x,0);ctx.lineTo(q.x,Math.min(H,zero));ctx.stroke();ctx.fillStyle='#738d99';ctx.fillText(f(x),q.x+4,H-18);}
 for(let y=Math.ceil(bottom/step)*step;y<top;y+=step){const q=toScreen({x:0,y});ctx.strokeStyle='#243b46';ctx.setLineDash([]);ctx.beginPath();ctx.moveTo(0,q.y);ctx.lineTo(W,q.y);ctx.stroke();ctx.fillStyle='#738d99';ctx.fillText(f(y),7,q.y+4);}
 for(const [y,label,color] of [[1,'y = 1 · limiting rim','#aa9b80'],[12,'y = 12 · display cutoff','#7796a7'],[0,'y = 0 · ideal boundary','#b2b4a9']]){const q=toScreen({x:0,y}).y;if(q<0||q>H)continue;ctx.strokeStyle=color;ctx.setLineDash(y===0?[]:[5,5]);ctx.beginPath();ctx.moveTo(0,q);ctx.lineTo(W,q);ctx.stroke();ctx.fillStyle=color;ctx.fillText(label,10,q+6);}ctx.setLineDash([]);
 if(rim<H&&zero>0){ctx.fillStyle='#aa9b80';ctx.fillText('INTRINSIC CONTINUATION · NO SURFACE',10,Math.min(H-30,rim+28));}
 ctx.save();ctx.beginPath();ctx.rect(0,0,W,Math.max(0,Math.min(H,zero)));ctx.clip();hitCurves=[];
 for(const o of state().objects){const r=results.get(o.id);if(!r||r.error)continue;const hot=selected===o.id||stage.includes(o.id);ctx.strokeStyle=hot?'#f6c784':'#78dbc1';ctx.lineWidth=hot?2.3:1.6;
  const curves=curveMap.get(o.id)||[];
  if(r.vertices){path(curves.flat(),true);ctx.fillStyle=hot?'#f6c78414':'#78dbc115';ctx.fill();}
  for(const pts of curves){path(pts);ctx.stroke();hitCurves.push({id:o.id,points:pts.map(toScreen)});}
  if(r.common){ctx.save();ctx.setLineDash([4,5]);ctx.strokeStyle='#bc9d68';ctx.lineWidth=1;path(G.samples(r.common));ctx.stroke();ctx.restore();}
  if(r.foot){const p=toScreen(r.foot);ctx.strokeStyle='#f6c784';ctx.strokeRect(p.x-3,p.y-3,6,6);}
  if(o.type==='distance'){const [a,b]=o.refs.map(id=>results.get(id).point);ctx.save();ctx.setLineDash([3,5]);if(r.measurement>1e-7)path(G.samples(G.geodesic(a,b),'segment',a,b));else ctx.beginPath();ctx.stroke();const p=toScreen(G.midpoint(a,b));ctx.fillStyle='#c2dfd8';ctx.fillText('d = '+f(r.measurement),p.x+7,p.y+5);ctx.restore();}
  if(o.type==='angle'){const [a,b,c]=o.refs.map(id=>results.get(id).point),u=G.tangent(b,a),v=G.tangent(b,c),p=toScreen(b);let t1=Math.atan2(-u.y,u.x),t2=Math.atan2(-v.y,v.x),delta=((t2-t1+3*Math.PI)%(2*Math.PI))-Math.PI;ctx.beginPath();ctx.arc(p.x,p.y,25,t1,t1+delta,delta<0);ctx.stroke();ctx.fillStyle='#c2dfd8';ctx.fillText(degrees(r.measurement),p.x+30*Math.cos(t1+delta/2),p.y+30*Math.sin(t1+delta/2));}
 }
 for(const o of state().objects){const r=results.get(o.id);if(!r?.point)continue;const p=toScreen(r.point),hot=o.id===selected||stage.includes(o.id);ctx.fillStyle=hot?'#f6c784':'#8de6d0';ctx.beginPath();ctx.arc(p.x,p.y,hot?5:4,0,G.TAU);ctx.fill();ctx.strokeStyle='#11232d';ctx.lineWidth=2;ctx.stroke();ctx.font='600 12px system-ui';ctx.fillText(o.name,p.x+9,p.y-14);}
 ctx.restore();
}
function mapXY(e){const r=canvas.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};}
function hitMap(q,pointsOnly=false){let best=null,dist=13;for(const o of state().objects){const p=results.get(o.id)?.point;if(!p)continue;const v=toScreen(p),d=Math.hypot(q.x-v.x,q.y-v.y);if(d<dist){best=o.id;dist=d;}}if(best||pointsOnly)return best;dist=8;for(const c of hitCurves)for(let i=1;i<c.points.length;i++){const a=c.points[i-1],b=c.points[i],dx=b.x-a.x,dy=b.y-a.y,t=Math.max(0,Math.min(1,((q.x-a.x)*dx+(q.y-a.y)*dy)/(dx*dx+dy*dy||1))),d=Math.hypot(q.x-a.x-t*dx,q.y-a.y-t*dy);if(d<dist){best=c.id;dist=d;}}return best;}
function canDrag(id){return tool==='select'&&!!id&&['point','on'].includes(state().objects.find(o=>o.id===id)?.type);}
function beginDrag(id){dragBefore=snapshot();selected=id;}
function drag(id,p){if(!G.validPoint(p))return;const o=state().objects.find(o=>o.id===id);if(!o)return;if(o.type==='point')Object.assign(o,p);else if(o.type==='on'){const host=results.get(o.refs[0]);o.t=host.circle?Math.atan2(p.y-host.circle.y,p.x-host.circle.x):G.param(host.line,G.project(p,host.line));}refresh();}
function endDrag(moved){if(dragBefore&&moved)commit(dragBefore);dragBefore=null;}
canvas.addEventListener('pointerdown',e=>{if(e.button!==0)return;const q=mapXY(e),id=hitMap(q,true);mapDown={q,id,view:{...view},moved:false};if(canDrag(id))beginDrag(id);canvas.setPointerCapture(e.pointerId);});
canvas.addEventListener('pointermove',e=>{if(!mapDown)return;const q=mapXY(e),dx=q.x-mapDown.q.x,dy=q.y-mapDown.q.y;if(Math.hypot(dx,dy)>4)mapDown.moved=true;if(!mapDown.moved)return;if(canDrag(mapDown.id))drag(mapDown.id,toWorld(q.x,q.y));else {view.x=mapDown.view.x-dx/view.scale;view.y=mapDown.view.y+dy/view.scale;refresh();}});
canvas.addEventListener('pointerup',e=>{if(!mapDown)return;const moved=mapDown.moved,q=mapXY(e);if(canDrag(mapDown.id))endDrag(moved);mapDown=null;if(!moved)click(hitMap(q),toWorld(q.x,q.y));});
canvas.addEventListener('pointercancel',()=>{if(mapDown)endDrag(mapDown.moved);mapDown=null;});
canvas.addEventListener('wheel',e=>{e.preventDefault();const q=mapXY(e),before=toWorld(q.x,q.y);view.scale=Math.max(3,Math.min(2500,view.scale*Math.exp(-e.deltaY*.001)));const after=toWorld(q.x,q.y);view.x+=before.x-after.x;view.y+=before.y-after.y;refresh();},{passive:false});
function fit(){const ps=[...results.values()].filter(r=>r.point).map(r=>r.point);if(!ps.length){view={x:0,y:3.5,scale:Math.min(W/6,H/7)};refresh();return;}const xs=ps.map(p=>p.x),ys=ps.map(p=>p.y),xmin=Math.min(...xs),xmax=Math.max(...xs),ymin=Math.min(0,...ys),ymax=Math.max(5,...ys);view.x=(xmin+xmax)/2;view.y=(ymin+ymax)/2;view.scale=Math.max(3,Math.min(120,(W-75)/Math.max(3,xmax-xmin),(H-85)/Math.max(5,ymax-ymin)));refresh();}
for(const [id,icon,label] of toolDefs){const b=document.createElement('button');b.dataset.tool=id;b.type='button';const span=document.createElement('span');span.textContent=icon;span.setAttribute('aria-hidden','true');b.append(span,document.createTextNode(label));b.onclick=()=>chooseTool(id);$('tools').append(b);}
const diniDialog=setupDini($('dini-open'));
$('cancel').onclick=cancel;$('finish').onclick=finishPolygon;$('resetmap').onclick=fit;$('reset3d').onclick=()=>surface?.reset();
for(const [id,,label] of toolDefs)$('tool-select').add(new Option(label,id));
$('tool-select').onchange=e=>chooseTool(e.target.value);
function showInspector(open){document.body.classList.toggle('inspector-open',open);$('inspector-toggle').setAttribute('aria-expanded',String(open));}
$('inspector-toggle').onclick=()=>showInspector(!document.body.classList.contains('inspector-open'));
$('close-inspector').onclick=()=>{showInspector(false);$('inspector-toggle').focus();};
document.addEventListener('keydown',e=>{if(diniDialog.open)return;if(e.key==='Escape'){showInspector(false);$('help-panel').hidden=true;$('help').setAttribute('aria-expanded','false');}});
$('undo').onclick=()=>{if(transaction){cancel();return;}history.undo();selected=null;save();refresh();};$('redo').onclick=()=>{cancel();history.redo();selected=null;save();refresh();};
$('new').onclick=()=>{cancel();const before=snapshot();history.state=S.empty();selected=null;tool='select';commit(before);};
$('delete').onclick=()=>{cancel();if(!selected)return;const before=snapshot(),n=S.cascade(state(),selected);selected=null;commit(before);notice(`Deleted ${n} object${n===1?'':'s'}, including dependents. Undo restores them.`);};
$('export').onclick=()=>{const blob=new Blob([JSON.stringify(transaction||state(),null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='pseudosphere-construction.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
$('import').addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;try{if(file.size>2e6)throw Error('File is too large (maximum 2 MB).');const imported=S.validate(JSON.parse(await file.text()));cancel();const before=snapshot();history.state=imported;selected=null;tool='select';commit(before);fit();notice('Construction imported. Undo restores your previous work.');}catch(err){notice('Import rejected: '+err.message+' Your construction is unchanged.');}e.target.value='';});
$('help').onclick=()=>{const hidden=!$('help-panel').hidden;$('help-panel').hidden=hidden;$('help').setAttribute('aria-expanded',String(!hidden));};
document.addEventListener('keydown',e=>{if(diniDialog.open)return;if(['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName))return;if(e.key==='Escape')cancel();if(e.key==='Enter'&&tool==='polygon')finishPolygon();if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();$('delete').click();}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();(e.shiftKey?$('redo'):$('undo')).click();}});
const observer=new ResizeObserver(()=>{const oldW=W,oldH=H;W=canvas.clientWidth;H=canvas.clientHeight;dpr=Math.min(devicePixelRatio,2);canvas.width=W*dpr;canvas.height=H*dpr;if(oldW&&oldH)view.scale=Math.max(3,Math.min(2500,view.scale*Math.min(W/oldW,H/oldH)));refresh();if(!oldW&&W&&H)fit();});observer.observe(canvas);
try{surface=new Surface($('surface'),{reference:()=>{const current=results.get(selected)?.point,last=results.get(stage.at(-1))?.point;return dragBefore?current?.x??view.x:last?.x??current?.x??view.x;},canDrag,beginDrag,drag,endDrag,click});}catch(e){const p=document.createElement('div');p.className='webgl-error';p.textContent='3D is unavailable in this browser. The intrinsic map and all construction tools remain available.';$('surface').append(p);console.warn('Pseudosphere WebGL unavailable:',e);}
refresh();if(storageError)notice(storageError);save();




