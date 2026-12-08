import * as THREE from 'three';
import {OrbitControls} from './vendor/package/examples/jsm/controls/OrbitControls.js';
import * as G from './geometry.js';
const vec = (v, s = 1) => new THREE.Vector3(v[0] * s, v[1] * s, v[2] * s);
const UNIT_SPHERE = new THREE.Sphere(new THREE.Vector3(), 1);

// Orthographic 3D view of the unit sphere, z up. Constructions arrive as sampled polylines.
export class Globe {
  constructor(container, cb) {
    this.el = container; this.cb = cb; this.points = []; this.lines = []; this.labels = []; this.ghosts = true;
    this.renderer = new THREE.WebGLRenderer({antialias: true, alpha: true});
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    container.append(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0e1626');
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .01, 100);
    this.camera.up.set(0, 0, 1);
    this.scene.add(this.camera);
    this.scene.add(new THREE.AmbientLight(0xbcd2ff, 1.25));
    const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(-1.5, 2, 4); this.camera.add(key);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    Object.assign(this.controls, {enableDamping: true, enablePan: false, minZoom: .45, maxZoom: 9, rotateSpeed: .75});
    this.controls.addEventListener('change', () => cb.cameraChange?.(this.direction()));
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 96), new THREE.MeshStandardMaterial({color: 0x23406b, roughness: .82, metalness: .05}));
    this.scene.add(this.mesh);
    for (const g of G.graticule()) this.scene.add(this.line(g.pts, g.major ? 0x7b9ccc : 0x3a5884, {opacity: g.major ? .9 : .55, radius: 1.0015}));
    this.overlay = new THREE.Group(); this.scene.add(this.overlay);
    this.tissot = new THREE.Group(); this.scene.add(this.tissot);
    this.objects = new THREE.Group(); this.scene.add(this.objects);
    this.ray = new THREE.Raycaster(); this.ray.params.Line.threshold = .02; this.pointer = new THREE.Vector2(); this.down = null;
    const c = this.renderer.domElement;
    c.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      const id = this.hitObject(e);
      this.down = {x: e.clientX, y: e.clientY, id, dragging: false};
      if (cb.canDrag(id)) { this.controls.enabled = false; c.setPointerCapture(e.pointerId); cb.beginDrag(id); }
    });
    c.addEventListener('pointermove', e => {
      if (!this.down || this.controls.enabled) return;
      if (Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 4) this.down.dragging = true;
      if (this.down.dragging) { const v = this.hit(e); if (v) cb.drag(this.down.id, v); }
    });
    c.addEventListener('pointerup', e => {
      if (!this.down) return;
      const moved = Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 5;
      if (!this.controls.enabled) cb.endDrag(this.down.dragging);
      this.controls.enabled = true;
      if (!moved) cb.click(this.down.id, this.hit(e));
      this.down = null;
    });
    c.addEventListener('pointercancel', () => { if (this.down && !this.controls.enabled) cb.endDrag(this.down.dragging); this.controls.enabled = true; this.down = null; });
    this.reset();
    this.resizeObserver = new ResizeObserver(() => this.resize()); this.resizeObserver.observe(container); this.resize();
    this.animate();
  }
  direction() { return this.camera.position.clone().sub(this.controls.target).normalize().toArray(); }
  lookFrom(v) { const d = this.camera.position.distanceTo(this.controls.target); this.camera.position.copy(vec(v, d)); this.controls.update(); }
  reset() { this.camera.position.copy(vec(G.fromLatLon(28, 22), 6)); this.camera.zoom = 1; this.camera.updateProjectionMatrix(); this.controls.target.set(0, 0, 0); this.controls.update(); }
  resize() {
    const w = this.el.clientWidth, h = this.el.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    const half = 1.22, a = w / h;
    Object.assign(this.camera, a >= 1 ? {left: -half * a, right: half * a, top: half, bottom: -half} : {left: -half, right: half, top: half / a, bottom: -half / a});
    this.camera.updateProjectionMatrix();
  }
  line(points, color, {opacity = 1, radius = 1.003, dash = false, ghost = false} = {}) {
    const geo = new THREE.BufferGeometry().setFromPoints(points.map(p => vec(p, radius)));
    const material = dash ? new THREE.LineDashedMaterial({color, dashSize: .035, gapSize: .03, transparent: true, opacity})
      : new THREE.LineBasicMaterial({color, transparent: opacity < 1 || ghost, opacity});
    if (ghost) { material.depthTest = false; material.depthWrite = false; }
    const line = new THREE.Line(geo, material);
    if (dash) line.computeLineDistances();
    if (ghost) line.renderOrder = -1;
    return line;
  }
  setRay(e) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
    this.ray.setFromCamera(this.pointer, this.camera);
  }
  hit(e) { this.setRay(e); const p = this.ray.ray.intersectSphere(UNIT_SPHERE, new THREE.Vector3()); return p ? G.unit(p.toArray()) : null; }
  hitObject(e) {
    this.setRay(e);
    const dir = new THREE.Vector3(...this.direction()), front = h => h.point.dot(dir) > -.01;
    for (const targets of [this.points, this.lines]) {
      const hit = this.ray.intersectObjects(targets).find(front);
      if (hit) return hit.object.userData.id;
    }
    return null;
  }
  clear(group) {
    group.traverse(o => { o.geometry?.dispose(); if (o.material) [].concat(o.material).forEach(m => m.dispose()); });
    group.clear();
  }
  // shapes: Map id → {lines, fill, feet}; styles decide colours.
  update(objects, results, shapes, selected, staged) {
    this.clear(this.objects); this.points = []; this.lines = []; this.labels = [];
    const labels = this.el.querySelector('.labels3d'); labels.replaceChildren();
    for (const o of objects) {
      const r = results.get(o.id);
      if (!r || r.error) continue;
      const hot = o.id === selected || staged.includes(o.id), color = hot ? 0xf6c784 : 0x8cc7ff, s = shapes.get(o.id);
      if (s.fill) {
        const pos = [];
        for (const tri of s.fill) for (const v of tri) pos.push(v[0] * 1.001, v[1] * 1.001, v[2] * 1.001);
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        const fill = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({color, transparent: true, opacity: hot ? .2 : .14, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1}));
        this.objects.add(fill);
      }
      for (const l of s.lines) {
        const front = this.line(l.pts, color, {dash: l.dash, opacity: l.thin ? .85 : 1});
        front.userData.id = o.id; this.lines.push(front); this.objects.add(front);
        if (this.ghosts) this.objects.add(this.line(l.pts, color, {ghost: true, opacity: .2}));
      }
      for (const f of s.feet) this.addPoint(f, 0xf6c784, null);
      if (r.point) this.addPoint(r.point, color, o.id, o.name);
    }
    // Picking may happen before the next frame renders: place new meshes now.
    this.objects.updateMatrixWorld(true);
  }
  setOverlay(items) {
    this.clear(this.overlay);
    for (const it of items) this.overlay.add(this.line(it.pts, it.color, {opacity: it.opacity ?? .8, dash: it.dash, radius: 1.002}));
  }
  setTissot(circles) {
    this.clear(this.tissot);
    for (const pts of circles || []) this.tissot.add(this.line(pts, 0xc3a6ff, {opacity: .6, radius: 1.002}));
  }
  addPoint(p, color, id, name) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(id ? .024 : .015, 14, 10), new THREE.MeshBasicMaterial({color}));
    m.position.copy(vec(p, 1.006)); m.userData.id = id; this.objects.add(m);
    if (!id) return;
    this.points.push(m);
    const label = document.createElement('span');
    label.className = 'label3d'; label.textContent = name; label.style.color = '#' + color.toString(16).padStart(6, '0');
    this.el.querySelector('.labels3d').append(label);
    this.labels.push({label, mesh: m});
  }
  animate() {
    requestAnimationFrame(() => this.animate());
    if (!this.el.clientWidth) return;
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    const dir = new THREE.Vector3(...this.direction()), w = this.el.clientWidth, h = this.el.clientHeight;
    for (const {label, mesh} of this.labels) {
      const v = mesh.position.clone().project(this.camera);
      label.hidden = mesh.position.dot(dir) < .02;
      label.style.left = (v.x + 1) * w / 2 + 'px';
      label.style.top = (1 - v.y) * h / 2 + 'px';
    }
  }
}
