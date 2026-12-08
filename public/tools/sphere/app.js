import * as G from './geometry.js';
import * as S from './state.js';
import * as P from './projections.js';
import {Globe} from './globe.js';
const $ = id => document.getElementById(id), KEY = 'atlas.sphere.v1', VIEW_KEY = 'atlas.sphere.view.v1';
const toolDefs = [['select', '↖', 'Select / move'], ['point', '•', 'Point'], ['on', '⊙', 'Point on object'], ['intersect', '✕', 'Intersection'], ['midpoint', '⋅', 'Midpoint'], ['antipode', '⇅', 'Antipode'], ['line', '◯', 'Great circle'], ['segment', '╱', 'Segment'], ['circle', '○', 'Small circle'], ['perpendicular', '⊥', 'Perpendicular'], ['bisector', '≑', 'Bisector'], ['pole', '✦', 'Poles of a line'], ['polar', '⊖', 'Polar great circle'], ['distance', '↔', 'Distance'], ['angle', '∠', 'Angle'], ['triangle', '△', 'Triangle'], ['polygon', '⬡', 'Polygon']];
const icons = Object.fromEntries(toolDefs.map(([id, icon]) => [id, icon]));
const FORMULAS = {orthographic: 'r = sin ρ', stereographic: 'r = 2 tan(ρ/2)', gnomonic: 'r = tan ρ', lambert: 'r = 2 sin(ρ/2)', equidistant: 'r = ρ', equirectangular: 'x = λ, y = φ', mercator: 'y = ln tan(π/4 + φ/2)', mollweide: '2θ + sin 2θ = π sin φ'};
const GRID = G.graticule(), TISSOT = G.tissot();

let initial = S.demo(), storageError = '';
try { const saved = localStorage.getItem(KEY); if (saved) initial = S.validate(JSON.parse(saved)); } catch { storageError = 'Saved construction could not be restored; the example is shown.'; }
const history = new S.History(initial);
let tool = 'select', selected = initial.objects.find(o => o.type === 'triangle')?.id || null, stage = [], transaction = null;
let results = new Map(), shapes = new Map(), hitCurves = [], dragBefore = null, globe = null, syncing = false, prefTimer = 0;
const prefs = {projection: 'stereographic', lat0: 28, lon0: 22, follow: true, tissot: false, mode: '3d', ghosts: true};
try { Object.assign(prefs, JSON.parse(localStorage.getItem(VIEW_KEY)) || {}); } catch { /* defaults */ }
if (!P.PROJECTIONS[prefs.projection]) prefs.projection = 'stereographic';
prefs.mode = '3d'; // Always open on the globe; the map is one click away.
let view = {x: 0, y: 0, scale: 100};
const canvas = $('map'), ctx = canvas.getContext('2d');
let W = 0, H = 0, dpr = 1, mapDown = null;

const f = (n, d = 3) => Number.isFinite(n) ? Number(n.toFixed(d)).toString() : '—';
const deg = r => f(r / G.DEG, 2) + '°';
const arcText = r => `${f(r, 4)} rad · ${deg(r)}`;
const km = r => Math.round(r * G.EARTH_KM).toLocaleString('en') + ' km';
const latlon = v => { const q = G.toLatLon(v); return `${f(Math.abs(q.lat), 2)}°${q.lat >= 0 ? 'N' : 'S'} ${f(Math.abs(q.lon), 2)}°${q.lon >= 0 ? 'E' : 'W'}`; };
function notice(s) { $('notice').textContent = s; }
function save() { try { localStorage.setItem(KEY, JSON.stringify(history.state)); $('save-status').textContent = 'Saved locally'; } catch { $('save-status').textContent = 'Export to save'; } }
function savePrefs() { clearTimeout(prefTimer); prefTimer = setTimeout(() => { try { localStorage.setItem(VIEW_KEY, JSON.stringify(prefs)); } catch { /* optional */ } }, 300); }
const state = () => history.state;
const snapshot = () => S.clone(state());
const find = id => state().objects.find(o => o.id === id);
function commit(before) { history.commit(before); save(); refresh(); }
function begin() { if (!transaction) transaction = snapshot(); }
function cancel() { if (transaction) history.state = transaction; transaction = null; stage = []; refresh(); }
function chooseTool(id) { cancel(); tool = id; notice(''); refresh(); }
function pointName() {
  const used = new Set(state().objects.map(o => o.name));
  for (let i = 0; i < 26; i++) { const name = String.fromCharCode(65 + i); if (!used.has(name)) return name; }
  for (let n = 1; ; n++) if (!used.has('P' + n)) return 'P' + n;
}
function newPoint(v) { const q = G.toLatLon(v); return S.add(state(), 'point', {lat: q.lat, lon: q.lon, name: pointName()}); }
function nameFor(type, refs) {
  const n = refs.map(id => find(id)?.name || id), j = n.join('');
  const names = {line: 'Great circle ' + j, segment: 'Segment ' + j, circle: `Circle ${n[0]} → ${n[1]}`, bisector: 'Bisector ' + j, polar: `Polar of ${n[0]}`, perpendicular: `⊥ ${n[0]} through ${n[1]}`, distance: 'Distance ' + j, angle: 'Angle ' + j, triangle: 'Triangle ' + j, polygon: 'Polygon ' + j};
  return (names[type] || toolDefs.find(t => t[0] === type)?.[2] || type).slice(0, 90);
}
function construct(type, refs, extra = {}) { return S.add(state(), type, {refs: [...refs], name: nameFor(type, refs), ...extra}); }
function finishAction(id) { selected = id; const before = transaction; transaction = null; stage = []; commit(before); }

function click(id, v) {
  notice('');
  const obj = find(id);
  if (tool === 'select') { selected = id; refresh(); return; }
  if (tool === 'point') {
    if (!v) return notice('Click on the sphere or inside the map.');
    const before = snapshot(), o = newPoint(v); selected = o.id; commit(before); return;
  }
  begin();
  if (tool === 'on' && stage.length === 1) {
    if (!v) return notice('Click near the host curve to place the point.');
    const cv = results.get(stage[0]).curve;
    const o = construct('on', stage, {t: G.clampParam(cv, G.curveParam(cv, v)), name: pointName()});
    finishAction(o.id); return;
  }
  const slot = tool === 'polygon' ? 'point' : S.INPUTS[tool][stage.length];
  if (slot === 'line' || slot === 'curve') {
    const ok = obj && (slot === 'line' ? S.LINE_TYPES : S.CURVE_TYPES).includes(obj.type);
    if (!ok) return notice(slot === 'line' ? 'Choose a great circle or segment, in either view or the object list.' : 'Choose a great circle, segment or small circle.');
    if (results.get(id)?.error) return notice('That input is currently undefined.');
    if (stage.includes(id)) return notice('Choose a different great circle.');
    stage.push(id); selected = id;
  } else {
    let input = obj && S.POINT_TYPES.includes(obj.type) ? obj : null;
    if (!input) { if (!v) return notice('Select an existing point, or click on the sphere.'); input = newPoint(v); }
    if (stage.includes(input.id)) {
      if (tool === 'polygon' && stage.length >= 3 && stage[0] === input.id) return finishPolygon();
      notice('Choose a different point.'); refresh(); return;
    }
    if (results.get(input.id)?.error) return notice('That point is currently undefined.');
    stage.push(input.id); selected = input.id;
  }
  if (tool === 'polygon' || tool === 'on' || stage.length < S.INPUTS[tool].length) { refresh(); return; }
  let created;
  if (S.PAIRED.includes(tool)) created = [0, 1].map(branch => construct(tool, stage, {branch, name: pointName()}));
  else if (tool === 'antipode') { const base = find(stage[0]).name + '′'; created = [construct(tool, stage, {name: state().objects.some(o => o.name === base) ? pointName() : base})]; }
  else created = [construct(tool, stage, S.POINT_TYPES.includes(tool) ? {name: pointName()} : {})];
  const checked = S.resolve(state()), bad = created.map(o => checked.get(o.id)).find(r => r.error);
  if (bad) { const msg = bad.error; cancel(); notice(msg); return; }
  finishAction(created[0].id);
}
function finishPolygon() {
  if (stage.length < 3) return notice('Choose at least three vertices.');
  const o = construct('polygon', stage), r = S.resolve(state()).get(o.id);
  if (r.error) { state().objects.pop(); notice(r.error); refresh(); return; }
  finishAction(o.id);
}
function prompt() {
  if (tool === 'select') return 'Select an object, or drag a free / constrained point in either view.';
  if (tool === 'point') return 'Click the sphere or the map to place a point.';
  if (tool === 'polygon') return `${stage.length} vertices · choose the next point, then Finish or Enter.`;
  if (tool === 'on') return stage.length ? 'Click near the host curve to place a constrained point.' : 'Choose a great circle, segment or small circle as the host.';
  const spec = S.INPUTS[tool], slot = spec[stage.length], label = toolDefs.find(t => t[0] === tool)[2];
  const what = slot === 'line' ? (stage.length ? 'a second great circle or segment' : 'a great circle or segment') : ['first', 'second', 'third'][stage.length] + ' point';
  return `${label} · choose ${what} (${stage.length + 1}/${spec.length})${tool === 'angle' ? ' · the vertex is the second point' : ''}${tool === 'circle' && !stage.length ? ' · the centre' : ''}.`;
}

function refresh() {
  $('tool-select').value = tool;
  results = S.resolve(state());
  shapes = new Map(state().objects.map(o => [o.id, S.shape(o, results.get(o.id))]));
  $('prompt').textContent = prompt();
  $('finish').hidden = tool !== 'polygon'; $('finish').disabled = stage.length < 3;
  $('cancel').disabled = !transaction;
  $('undo').disabled = !history.past.length && !transaction; $('redo').disabled = !history.future.length;
  $('delete').disabled = !selected; $('object-count').textContent = state().objects.length;
  $('center-sel').disabled = !results.get(selected)?.point;
  for (const b of $('tools').children) { b.classList.toggle('active', b.dataset.tool === tool); b.setAttribute('aria-pressed', String(b.dataset.tool === tool)); }
  renderList(); renderInspector(); drawMap();
  globe?.update(state().objects, results, shapes, selected, stage);
}
function renderList() {
  const nodes = [];
  for (const o of state().objects) {
    const r = results.get(o.id), b = document.createElement('button');
    b.type = 'button'; b.className = [o.id === selected ? 'selected' : '', stage.includes(o.id) ? 'staged' : '', r.error ? 'undefined' : ''].join(' ');
    const icon = document.createElement('span'); icon.className = 'object-icon'; icon.textContent = icons[o.type] || '⋅';
    const label = document.createElement('span'); label.textContent = o.name;
    const small = document.createElement('small');
    small.textContent = r.error ? 'Undefined · ' + r.error : r.point ? latlon(r.point) : (toolDefs.find(t => t[0] === o.type)?.[2] || o.type).toLowerCase();
    label.append(small); b.append(icon, label);
    b.addEventListener('click', () => click(o.id, r.point || null));
    nodes.push(b);
  }
  $('objects').replaceChildren(...nodes);
}
function metric(parent, label, value) {
  const d = document.createElement('div'); d.className = 'metric';
  const k = document.createElement('span'); k.textContent = label;
  const v = document.createElement('b'); v.textContent = value;
  d.append(k, v); parent.append(d);
}
function paragraph(parent, text) { const p = document.createElement('p'); p.textContent = text; parent.append(p); }
function renderInspector() {
  const el = $('selection'); el.replaceChildren();
  const o = find(selected), r = o && results.get(o.id);
  const title = document.createElement('h2');
  if (!o) { title.textContent = 'Explore the sphere'; el.append(title); paragraph(el, 'Choose an object to inspect its spherical geometry.'); coordinateForm(el, null); return; }
  title.textContent = o.name; el.append(title);
  if (r.error) { paragraph(el, r.error); paragraph(el, 'Move the inputs to recover this dependent object.'); return; }
  const names = (o.refs || []).map(id => find(id)?.name || id);
  if (r.point) {
    const q = G.toLatLon(r.point);
    metric(el, 'Latitude', f(q.lat, 4) + '°'); metric(el, 'Longitude', f(q.lon, 4) + '°'); metric(el, 'Antipode', latlon(G.scale(r.point, -1)));
    if (o.type === 'intersect') paragraph(el, 'Two great circles always meet in a pair of antipodal points.');
    if (o.type === 'pole') paragraph(el, 'A pole lies 90° from every point of its great circle.');
    if (o.type === 'point') coordinateForm(el, o);
  }
  if (r.curve) {
    const cv = r.curve;
    if (G.isGreat(cv)) {
      metric(el, 'Pole', latlon(cv.c));
      if (cv.closed) metric(el, 'Length', '2π · 360°');
      else { metric(el, 'Length', arcText(cv.t1)); metric(el, 'On Earth', km(cv.t1)); }
      if (o.type === 'bisector') paragraph(el, 'Every point is equidistant from both inputs.');
      if (o.type === 'polar') paragraph(el, `Every point lies 90° from ${names[0]}.`);
    } else {
      metric(el, 'Centre', latlon(cv.c)); metric(el, 'Angular radius', arcText(cv.r));
      metric(el, 'Circumference', f(G.TAU * Math.sin(cv.r), 4)); metric(el, 'Cap area', f(G.TAU * (1 - Math.cos(cv.r)), 4) + ' sr');
      metric(el, 'Geodesic curvature', f(1 / Math.tan(cv.r), 4));
      paragraph(el, 'Circumference 2π sin r is shorter than the flat 2πr.');
    }
  }
  if (r.foot) { const p = results.get(o.refs[1])?.point; metric(el, 'Foot', latlon(r.foot)); if (p) metric(el, 'Distance to line', arcText(G.distance(p, r.foot))); paragraph(el, 'Gold marks the foot of the perpendicular.'); }
  if (o.type === 'distance') { const d = r.measurement; metric(el, 'Angular distance', arcText(d)); metric(el, 'Chord', f(2 * Math.sin(d / 2), 5)); metric(el, 'On Earth', km(d)); }
  if (o.type === 'angle') { metric(el, 'Angle at ' + names[1], deg(r.measurement)); paragraph(el, 'Between the two great-circle tangents.'); }
  if (r.stats) {
    const st = r.stats;
    if (st.sides) st.sides.forEach((s, i) => metric(el, 'Side ' + names[(i + 1) % 3] + names[(i + 2) % 3], deg(s)));
    if (st.angles) { st.angles.forEach((a, i) => metric(el, 'Angle ' + names[i], deg(a))); metric(el, 'Angle sum', deg(st.angles.reduce((s, a) => s + a, 0))); }
    metric(el, 'Perimeter', arcText(st.perimeter));
    metric(el, 'Area (excess)', f(st.area, 5) + ' sr');
    metric(el, 'Share of sphere', f(100 * st.area / (4 * Math.PI), 3) + ' %');
    metric(el, 'On Earth', Math.round(st.area * G.EARTH_KM ** 2).toLocaleString('en') + ' km²');
    paragraph(el, st.angles ? 'Area = angle sum − π (Girard). The sum always exceeds 180°.' : 'Area = Σ interior angles − (n − 2)π.');
  }
  const note = document.createElement('small');
  note.textContent = 'ID ' + o.id + (o.refs?.length ? ' · inputs ' + names.join(', ') : ' · independent point');
  el.append(note);
}
function coordinateForm(el, o) {
  const form = document.createElement('form'); form.className = 'coordinates';
  const label = document.createElement('p'); label.textContent = o ? 'Edit coordinates (degrees)' : 'Create a point by latitude / longitude'; form.append(label);
  for (const [key, value, text] of [['lat', o?.lat ?? 0, 'Latitude'], ['lon', o?.lon ?? 0, 'Longitude']]) {
    const wrap = document.createElement('label'); wrap.textContent = text + ' ';
    const input = document.createElement('input');
    Object.assign(input, {name: key, type: 'number', step: 'any', required: true, value: Number(value.toFixed(6))});
    input.setAttribute('aria-label', text);
    wrap.append(input); form.append(wrap);
  }
  const b = document.createElement('button'); b.textContent = o ? 'Apply coordinates' : 'Create point'; form.append(b);
  form.addEventListener('submit', e => {
    e.preventDefault();
    const p = {lat: Number(form.elements.lat.value), lon: Number(form.elements.lon.value)};
    if (!G.validLatLon(p)) return notice('Use −90 ≤ latitude ≤ 90 and −360 ≤ longitude ≤ 360.');
    cancel();
    const before = snapshot();
    if (o) Object.assign(find(o.id), p);
    else { const created = newPoint(G.fromLatLon(p.lat, p.lon)); Object.assign(created, p); selected = created.id; tool = 'select'; }
    commit(before);
  });
  el.append(form);
}

// ——— Map ———
const proj = () => P.PROJECTIONS[prefs.projection];
const mapFrame = () => P.frame(proj().family === 'azimuthal' ? prefs.lat0 : 0, prefs.lon0);
const toScreen = q => ({x: W / 2 + (q.x - view.x) * view.scale, y: H / 2 - (q.y - view.y) * view.scale});
const toMap = (x, y) => ({x: view.x + (x - W / 2) / view.scale, y: view.y - (y - H / 2) / view.scale});
function sphereAt(sx, sy, F = mapFrame()) { const q = toMap(sx, sy), L = proj().inverse(q.x, q.y); return L ? G.unit(P.global(L, F)) : null; }
function projectPoint(v, F) { const q = proj().forward(P.local(v, F)); return q && toScreen(q); }
function path(points) { ctx.beginPath(); points.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); }
function strokePieces(pts, Pj, F, record) { for (const part of P.projectPath(pts, Pj, F)) { const sp = part.map(toScreen); path(sp); ctx.stroke(); record?.(sp); } }
function drawMap() {
  if (!W || !H) return;
  const Pj = proj(), F = mapFrame();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#0b131f'; ctx.fillRect(0, 0, W, H);
  const outline = Pj.outline().map(toScreen);
  path(outline); ctx.closePath(); ctx.fillStyle = '#12213a'; ctx.fill();
  ctx.lineWidth = 1;
  for (const g of GRID) { ctx.strokeStyle = g.major ? '#4d6b98' : '#243a5c'; strokePieces(g.pts, Pj, F); }
  if (prefs.tissot) {
    ctx.strokeStyle = '#c3a6ffb0'; ctx.fillStyle = '#c3a6ff2a';
    for (const c of TISSOT) { const parts = P.projectPath(c, Pj, F); for (const part of parts) { path(part.map(toScreen)); if (parts.length === 1) ctx.fill(); ctx.stroke(); } }
  }
  path(outline); ctx.strokeStyle = Pj.open ? '#4a5d80' : '#8aa5c9'; ctx.setLineDash(Pj.open ? [5, 5] : []); ctx.stroke(); ctx.setLineDash([]);
  hitCurves = [];
  ctx.font = '11px system-ui'; ctx.textBaseline = 'middle';
  for (const o of state().objects) {
    const r = results.get(o.id), s = shapes.get(o.id);
    if (!r || r.error || !s) continue;
    const hot = selected === o.id || stage.includes(o.id), color = hot ? '#f6c784' : '#8cc7ff';
    if (s.fill) {
      ctx.beginPath();
      for (const tri of s.fill) {
        const q = P.projectTriangle(tri, Pj, F);
        if (!q) continue;
        const [a, b, c] = q.map(toScreen);
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.closePath();
      }
      ctx.fillStyle = hot ? '#f6c78430' : '#8cc7ff26'; ctx.fill();
    }
    ctx.strokeStyle = color;
    for (const l of s.lines) {
      ctx.lineWidth = l.thin ? 1.2 : hot ? 2.4 : 1.7; ctx.setLineDash(l.dash ? [4, 5] : []);
      strokePieces(l.pts, Pj, F, sp => hitCurves.push({id: o.id, points: sp}));
    }
    ctx.setLineDash([]);
    for (const foot of s.feet) { const p = projectPoint(foot, F); if (p) { ctx.strokeStyle = '#f6c784'; ctx.lineWidth = 1.5; ctx.strokeRect(p.x - 3.5, p.y - 3.5, 7, 7); } }
    for (const m of s.marks) {
      const p = projectPoint(m.v, F);
      if (!p) continue;
      ctx.fillStyle = hot ? '#f6c784' : '#c6defa';
      ctx.fillText(m.kind === 'angle' ? deg(m.value) : 'd = ' + deg(m.value), p.x + 6, p.y);
    }
  }
  if (Pj.family === 'azimuthal') { const c = toScreen({x: 0, y: 0}); ctx.strokeStyle = '#c3a6ff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(c.x - 6, c.y); ctx.lineTo(c.x + 6, c.y); ctx.moveTo(c.x, c.y - 6); ctx.lineTo(c.x, c.y + 6); ctx.stroke(); }
  ctx.font = '600 12px system-ui'; ctx.textBaseline = 'alphabetic';
  for (const o of state().objects) {
    const r = results.get(o.id);
    if (!r?.point) continue;
    const p = projectPoint(r.point, F);
    if (!p) continue;
    const hot = o.id === selected || stage.includes(o.id);
    ctx.fillStyle = hot ? '#f6c784' : '#a9d4ff'; ctx.beginPath(); ctx.arc(p.x, p.y, hot ? 5 : 4, 0, G.TAU); ctx.fill();
    ctx.strokeStyle = '#0b131f'; ctx.lineWidth = 2; ctx.stroke(); ctx.fillText(o.name, p.x + 8, p.y - 8);
  }
  const q = G.toLatLon(F.c);
  $('map-centre').textContent = Pj.family === 'azimuthal' ? 'Centre ' + latlon(F.c) : `Central meridian ${f(Math.abs(q.lon), 1)}°${q.lon >= 0 ? 'E' : 'W'}`;
}
function updateProjectionText() {
  const Pj = proj();
  $('proj-name').textContent = Pj.name; $('proj-property').textContent = Pj.property; $('map-badge').textContent = FORMULAS[prefs.projection];
  $('projection').value = prefs.projection;
}
function updateOverlay() {
  if (!globe) return;
  const items = [];
  if (prefs.mode !== '3d') {
    const Pj = proj(), F = mapFrame(), lilac = 0xc3a6ff;
    items.push({pts: G.sampleCurve(G.makeCurve(F.c, 1.8 * G.DEG, F.e)), color: lilac, opacity: 1});
    if (Pj.family === 'azimuthal' && Pj.maxRho < Math.PI - .01) items.push({pts: G.sampleCurve(G.makeCurve(F.c, Pj.maxRho, F.e)), color: lilac, dash: true});
    if (Pj.family === 'cylindrical') {
      items.push({pts: G.sampleCurve(G.makeCurve(F.e, Math.PI / 2, F.n, Math.PI, G.TAU)), color: lilac, dash: true});
      if (Pj.maxLat < Math.PI / 2 - .01) for (const s of [1, -1]) items.push({pts: G.sampleCurve(G.makeCurve(G.scale(F.n, s), Math.PI / 2 - Pj.maxLat, F.e)), color: lilac, dash: true});
    }
  }
  globe.setOverlay(items);
}
function centreChanged(fromMap) {
  if (fromMap && prefs.follow && globe) { syncing = true; globe.lookFrom(G.fromLatLon(prefs.lat0, prefs.lon0)); syncing = false; }
  drawMap(); updateOverlay(); savePrefs();
}
function mapXY(e) { const r = canvas.getBoundingClientRect(); return {x: e.clientX - r.left, y: e.clientY - r.top}; }
function hitMap(q, pointsOnly = false) {
  const F = mapFrame();
  let best = null, dist = 13;
  for (const o of state().objects) {
    const v = results.get(o.id)?.point, p = v && projectPoint(v, F);
    if (!p) continue;
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    if (d < dist) { best = o.id; dist = d; }
  }
  if (best || pointsOnly) return best;
  dist = 8;
  for (const c of hitCurves) for (let i = 1; i < c.points.length; i++) {
    const a = c.points[i - 1], b = c.points[i], dx = b.x - a.x, dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    const d = Math.hypot(q.x - a.x - t * dx, q.y - a.y - t * dy);
    if (d < dist) { best = c.id; dist = d; }
  }
  return best;
}
function rotate(v, k, a) { const c = Math.cos(a), s = Math.sin(a), kv = G.cross(k, v), d = G.dot(k, v); return [0, 1, 2].map(i => v[i] * c + kv[i] * s + k[i] * d * (1 - c)); }

// ——— Shared drag / pick callbacks ———
function canDrag(id) { return tool === 'select' && !!id && ['point', 'on'].includes(find(id)?.type); }
function beginDrag(id) { dragBefore = snapshot(); selected = id; }
function drag(id, v) {
  const o = find(id);
  if (!o || !v) return;
  if (o.type === 'point') Object.assign(o, G.toLatLon(v));
  else if (o.type === 'on') { const cv = results.get(o.refs[0])?.curve; if (!cv) return; o.t = G.clampParam(cv, G.curveParam(cv, v)); }
  refresh();
}
function endDrag(moved) { if (dragBefore && moved) commit(dragBefore); dragBefore = null; }

canvas.addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  const q = mapXY(e), id = hitMap(q, true), F = mapFrame();
  mapDown = {q, id, F, v0: sphereAt(q.x, q.y, F), lat0: prefs.lat0, lon0: prefs.lon0, view: {...view}, moved: false};
  if (canDrag(id)) beginDrag(id);
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', e => {
  if (!mapDown) return;
  const q = mapXY(e), dx = q.x - mapDown.q.x, dy = q.y - mapDown.q.y;
  if (Math.hypot(dx, dy) > 4) mapDown.moved = true;
  if (!mapDown.moved) return;
  if (canDrag(mapDown.id)) { drag(mapDown.id, sphereAt(q.x, q.y)); return; }
  const az = proj().family === 'azimuthal';
  if (az && !e.shiftKey) {
    // Grab the sphere: rotate the centre so the point under the cursor follows it.
    const v1 = sphereAt(q.x, q.y, mapDown.F), v0 = mapDown.v0;
    if (v0 && v1 && G.distance(v0, v1) > 1e-9) {
      const c = rotate(mapDown.F.c, G.unit(G.cross(v1, v0)), G.distance(v0, v1)), ll = G.toLatLon(c);
      prefs.lat0 = ll.lat; prefs.lon0 = ll.lon;
    } else if (!v0 || !v1) {
      prefs.lat0 = Math.max(-90, Math.min(90, mapDown.lat0 + dy / view.scale / G.DEG)); prefs.lon0 = G.wrapLon(mapDown.lon0 - dx / view.scale / G.DEG);
    }
  } else if (az) { view.x = mapDown.view.x - dx / view.scale; view.y = mapDown.view.y + dy / view.scale; }
  else { prefs.lon0 = G.wrapLon(mapDown.lon0 - dx / view.scale / G.DEG); view.y = mapDown.view.y + dy / view.scale; }
  centreChanged(true);
});
canvas.addEventListener('pointerup', e => {
  if (!mapDown) return;
  const moved = mapDown.moved, q = mapXY(e);
  if (canDrag(mapDown.id)) endDrag(moved);
  mapDown = null;
  if (!moved) click(hitMap(q), sphereAt(q.x, q.y));
});
canvas.addEventListener('pointercancel', () => { if (mapDown && canDrag(mapDown.id)) endDrag(mapDown.moved); mapDown = null; });
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  const q = mapXY(e), before = toMap(q.x, q.y);
  view.scale = Math.max(15, Math.min(6000, view.scale * Math.exp(-e.deltaY * .0012)));
  const after = toMap(q.x, q.y);
  view.x += before.x - after.x; view.y += before.y - after.y;
  drawMap();
}, {passive: false});
function fit() { const [hw, hh] = proj().half; view = {x: 0, y: 0, scale: Math.max(15, Math.min(W / (2 * hw), H / (2 * hh)) * .96)}; drawMap(); }

// ——— Controls ———
for (const [id, icon, label] of toolDefs) {
  const b = document.createElement('button'); b.dataset.tool = id; b.type = 'button';
  const span = document.createElement('span'); span.textContent = icon; span.setAttribute('aria-hidden', 'true');
  b.append(span, document.createTextNode(label)); b.onclick = () => chooseTool(id); $('tools').append(b);
  $('tool-select').add(new Option(label, id));
}
for (const [key, p] of Object.entries(P.PROJECTIONS)) $('projection').add(new Option(p.name, key));
$('tool-select').onchange = e => chooseTool(e.target.value);
$('projection').onchange = e => { prefs.projection = e.target.value; updateProjectionText(); fit(); updateOverlay(); savePrefs(); };
$('follow').checked = prefs.follow; $('tissot').checked = prefs.tissot; $('ghosts').checked = prefs.ghosts;
$('follow').onchange = e => { prefs.follow = e.target.checked; if (prefs.follow && globe) { const ll = G.toLatLon(globe.direction()); prefs.lat0 = ll.lat; prefs.lon0 = ll.lon; } centreChanged(false); };
$('tissot').onchange = e => { prefs.tissot = e.target.checked; globe?.setTissot(prefs.tissot ? TISSOT : null); drawMap(); savePrefs(); };
$('ghosts').onchange = e => { prefs.ghosts = e.target.checked; if (globe) globe.ghosts = prefs.ghosts; refresh(); savePrefs(); };
$('center-sel').onclick = () => {
  const v = results.get(selected)?.point;
  if (!v) return;
  const ll = G.toLatLon(v); prefs.lat0 = ll.lat; prefs.lon0 = ll.lon; view.x = 0; view.y = 0; centreChanged(true);
};
function setMode(mode) {
  prefs.mode = mode;
  $('views').className = 'views mode-' + mode;
  for (const b of document.querySelectorAll('.segmented button')) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
  updateOverlay(); savePrefs();
}
for (const b of document.querySelectorAll('.segmented button')) b.onclick = () => setMode(b.dataset.mode);
$('cancel').onclick = cancel; $('finish').onclick = finishPolygon; $('resetmap').onclick = fit; $('reset3d').onclick = () => globe?.reset();
function showInspector(open) { document.body.classList.toggle('inspector-open', open); $('inspector-toggle').setAttribute('aria-expanded', String(open)); }
$('inspector-toggle').onclick = () => showInspector(!document.body.classList.contains('inspector-open'));
$('close-inspector').onclick = () => { showInspector(false); $('inspector-toggle').focus(); };
$('undo').onclick = () => { if (transaction) { cancel(); return; } history.undo(); selected = null; save(); refresh(); };
$('redo').onclick = () => { cancel(); history.redo(); selected = null; save(); refresh(); };
$('new').onclick = () => { cancel(); const before = snapshot(); history.state = S.empty(); selected = null; tool = 'select'; commit(before); };
$('delete').onclick = () => {
  cancel();
  if (!selected) return;
  const before = snapshot(), n = S.cascade(state(), selected); selected = null; commit(before);
  notice(`Deleted ${n} object${n === 1 ? '' : 's'}, including dependents. Undo restores them.`);
};
$('export').onclick = () => {
  const blob = new Blob([JSON.stringify(transaction || state(), null, 2)], {type: 'application/json'}), url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = 'sphere-construction.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
};
$('import').addEventListener('change', async e => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    if (file.size > 2e6) throw Error('File is too large (maximum 2 MB).');
    const imported = S.validate(JSON.parse(await file.text()));
    cancel(); const before = snapshot(); history.state = imported; selected = null; tool = 'select'; commit(before);
    notice('Construction imported. Undo restores your previous work.');
  } catch (err) { notice('Import rejected: ' + err.message + ' Your construction is unchanged.'); }
  e.target.value = '';
});
$('help').onclick = () => { const hidden = !$('help-panel').hidden; $('help-panel').hidden = hidden; $('help').setAttribute('aria-expanded', String(!hidden)); };
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { showInspector(false); $('help-panel').hidden = true; $('help').setAttribute('aria-expanded', 'false'); }
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
  if (e.key === 'Escape') cancel();
  if (e.key === 'Enter' && tool === 'polygon') finishPolygon();
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); $('delete').click(); }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); (e.shiftKey ? $('redo') : $('undo')).click(); }
});
new ResizeObserver(() => {
  const oldW = W;
  W = canvas.clientWidth; H = canvas.clientHeight; dpr = Math.min(devicePixelRatio, 2);
  canvas.width = W * dpr; canvas.height = H * dpr;
  if (!oldW && W && H) fit(); else drawMap();
}).observe(canvas);

try {
  syncing = true;
  globe = new Globe($('globe'), {canDrag, beginDrag, drag, endDrag, click, cameraChange: dir => {
    if (syncing || !prefs.follow) return;
    const ll = G.toLatLon(dir); prefs.lat0 = ll.lat; prefs.lon0 = ll.lon; drawMap(); updateOverlay(); savePrefs();
  }});
  globe.ghosts = prefs.ghosts;
  if (prefs.follow) globe.lookFrom(G.fromLatLon(prefs.lat0, prefs.lon0));
  syncing = false;
  if (prefs.tissot) globe.setTissot(TISSOT);
} catch (e) {
  syncing = false;
  const p = document.createElement('div'); p.className = 'webgl-error'; p.textContent = '3D is unavailable in this browser. The map and all construction tools remain available.';
  $('globe').append(p); console.warn('Sphere WebGL unavailable:', e);
}
updateProjectionText(); setMode(prefs.mode); refresh();
if (storageError) notice(storageError);
save();
