import * as THREE from 'three';
import {OrbitControls} from './vendor/package/examples/jsm/controls/OrbitControls.js';
import * as G from './geometry.js';
export class Surface {
 constructor(container,callbacks){
  this.el=container;this.callbacks=callbacks;this.points=[];this.lines=[];this.labels=[];
  this.renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});this.renderer.setPixelRatio(Math.min(devicePixelRatio,2));container.append(this.renderer.domElement);
  this.scene=new THREE.Scene();this.scene.background=new THREE.Color('#111f28');this.camera=new THREE.OrthographicCamera(-1.6,1.6,2,-2,.01,100);this.camera.up.set(0,1,0);
  this.controls=new OrbitControls(this.camera,this.renderer.domElement);this.controls.enableDamping=true;this.controls.minZoom=.4;this.controls.maxZoom=6;this.controls.target.set(0,1.03,0);this.reset();
  this.scene.add(new THREE.AmbientLight(0xb4e9e3,1.9));const light=new THREE.DirectionalLight(0xd2fff1,2.1);light.position.set(3,5,4);this.scene.add(light);const fill=new THREE.DirectionalLight(0x6088c7,1.2);fill.position.set(-4,2,-2);this.scene.add(fill);
  const pos=[],indices=[],nu=192,nv=120;for(let j=0;j<=nv;j++){const y=1+11*(j/nv)**1.6;for(let i=0;i<=nu;i++){const p=G.embed({x:G.TAU*i/nu,y});pos.push(p[0],p[2],p[1]);}}for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const a=j*(nu+1)+i,b=a+nu+1;indices.push(a,b,a+1,b,b+1,a+1);}const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setIndex(indices);geo.computeVertexNormals();
  this.mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:0x326f70,roughness:.7,metalness:.1,side:THREE.DoubleSide}));this.scene.add(this.mesh);
  for(let i=0;i<16;i++){const x=G.TAU*i/16,pts=Array.from({length:151},(_,j)=>({x,y:1+11*j/150}));this.scene.add(this.stroke(pts,i===0?0x9ac4b4:0x3c777b,i===0?.85:.35));}
  for(const y of [1,1.25,1.6,2.2,3.2,5,8,12])this.scene.add(this.stroke(Array.from({length:241},(_,j)=>({x:G.TAU*j/240,y})),y===1?0x9cbbb8:0x437a80,y===1?.9:.4));
  this.objects=new THREE.Group();this.scene.add(this.objects);this.ray=new THREE.Raycaster();this.ray.params.Line.threshold=.018;this.pointer=new THREE.Vector2();this.down=null;this.dragging=false;
  const c=this.renderer.domElement;
  c.addEventListener('pointerdown',e=>{if(e.button!==0)return;const hit=this.hit(e),id=this.hitPoint(e);this.down={x:e.clientX,y:e.clientY,id,hit};this.dragging=false;if(callbacks.canDrag(id)){this.controls.enabled=false;c.setPointerCapture(e.pointerId);callbacks.beginDrag(id);} });
  c.addEventListener('pointermove',e=>{if(!this.down||this.controls.enabled)return;if(Math.hypot(e.clientX-this.down.x,e.clientY-this.down.y)>4)this.dragging=true;if(this.dragging){const hit=this.hit(e);if(hit)callbacks.drag(this.down.id,hit);}});
  c.addEventListener('pointerup',e=>{if(!this.down)return;const moved=Math.hypot(e.clientX-this.down.x,e.clientY-this.down.y)>5;if(!this.controls.enabled)callbacks.endDrag(this.dragging);this.controls.enabled=true;if(!moved){const p=this.hit(e);callbacks.click(this.down.id,p);}this.down=null;});
  c.addEventListener('pointercancel',()=>{if(this.down&&!this.controls.enabled)callbacks.endDrag(this.dragging);this.controls.enabled=true;this.down=null;});
  this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(container);this.resize();this.animate();
 }
 reset(){this.camera.position.set(3,2.1,4.1);this.camera.zoom=1;this.camera.updateProjectionMatrix();this.controls?.target.set(0,1.03,0);this.controls?.update();}
 resize(){const w=this.el.clientWidth,h=this.el.clientHeight;if(!w||!h)return;this.renderer.setSize(w,h);const half=1.65;this.camera.left=-half*w/h;this.camera.right=half*w/h;this.camera.top=half;this.camera.bottom=-half;this.camera.updateProjectionMatrix();}
 stroke(points,color,opacity=1){const vs=points.map(p=>{const q=G.embed({x:p.x,y:Math.max(1,p.y)});return new THREE.Vector3(q[0]*1.004,q[2]+.001,q[1]*1.004);});const geo=new THREE.BufferGeometry().setFromPoints(vs);return new THREE.Line(geo,new THREE.LineBasicMaterial({color,transparent:opacity<1,opacity,depthTest:true}));}
 setRay(e){const r=this.renderer.domElement.getBoundingClientRect();this.pointer.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);this.ray.setFromCamera(this.pointer,this.camera);}
 hit(e){this.setRay(e);const hit=this.ray.intersectObject(this.mesh)[0];if(!hit)return null;return G.inversePick([hit.point.x,hit.point.z,hit.point.y],this.callbacks.reference());}
 hitPoint(e){this.setRay(e);const s=this.ray.intersectObject(this.mesh)[0];for(const targets of [this.points,this.lines]){const p=this.ray.intersectObjects(targets).find(hit=>!s||hit.distance<s.distance+.025);if(p)return p.object.userData.id;}return null;}
 update(objects,results,curveMap,selected,staged){
  this.objects.traverse(o=>{o.geometry?.dispose();if(o.material){if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());else o.material.dispose();}});this.objects.clear();this.points=[];this.lines=[];this.labels=[];this.el.querySelector('#labels3d').replaceChildren();
  for(const o of objects){const r=results.get(o.id);if(!r||r.error)continue;const hot=o.id===selected||staged.includes(o.id),color=hot?0xf6c784:0x78dbc1;
   for(const pts of curveMap.get(o.id)||[])for(const part of G.clipSurface(pts)){const line=this.stroke(part,color);line.userData.id=o.id;this.lines.push(line);this.objects.add(line);}
   if(r.common)for(const part of G.clipSurface(G.samples(r.common)))this.objects.add(this.stroke(part,0xbe9d68,.6));
   if(r.foot&&r.foot.y>=1&&r.foot.y<=12)this.addPoint(r.foot,0xf6c784,null,'foot');
   if(r.point&&r.point.y>=1&&r.point.y<=12)this.addPoint(r.point,color,o.id,o.name);
  }
 }
 addPoint(p,color,id,name){const q=G.embed(p),m=new THREE.Mesh(new THREE.SphereGeometry(id ? .025 : .014,12,8),new THREE.MeshBasicMaterial({color}));m.position.set(q[0]*1.007,q[2]+.003,q[1]*1.007);m.userData.id=id;this.objects.add(m);if(id)this.points.push(m);const label=document.createElement('span');label.className='label3d';label.textContent=name;label.style.color='#'+color.toString(16);this.el.querySelector('#labels3d').append(label);this.labels.push({label,mesh:m});}
 animate(){requestAnimationFrame(()=>this.animate());this.controls.update();this.renderer.render(this.scene,this.camera);for(const {label,mesh} of this.labels){const v=mesh.position.clone().project(this.camera);this.ray.setFromCamera(new THREE.Vector2(v.x,v.y),this.camera);const surface=this.ray.intersectObject(this.mesh)[0],d=this.ray.ray.origin.distanceTo(mesh.position);label.hidden=!!surface&&surface.distance<d-.027;label.style.left=(v.x+1)*this.el.clientWidth/2+'px';label.style.top=(1-v.y)*this.el.clientHeight/2+'px';}}
}

