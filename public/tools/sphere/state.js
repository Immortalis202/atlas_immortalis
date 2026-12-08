import * as G from './geometry.js';
export const TYPES = ['point', 'on', 'intersect', 'midpoint', 'antipode', 'pole', 'line', 'segment', 'circle', 'perpendicular', 'bisector', 'polar', 'distance', 'angle', 'triangle', 'polygon'];
export const LINE_TYPES = ['line', 'segment', 'perpendicular', 'bisector', 'polar'];
export const CURVE_TYPES = [...LINE_TYPES, 'circle'];
export const POINT_TYPES = ['point', 'on', 'intersect', 'midpoint', 'antipode', 'pole'];
export const PAIRED = ['intersect', 'pole'];
// Inputs per construction: point, line (a great-circle object) or curve (great or small circle).
// Polygon takes three or more points; "on" takes a curve and then a click position.
export const INPUTS = {
  point: [], on: ['curve'], intersect: ['line', 'line'], midpoint: ['point', 'point'], antipode: ['point'], pole: ['line'],
  line: ['point', 'point'], segment: ['point', 'point'], circle: ['point', 'point'], perpendicular: ['line', 'point'],
  bisector: ['point', 'point'], polar: ['point'], distance: ['point', 'point'], angle: ['point', 'point', 'point'],
  triangle: ['point', 'point', 'point'], polygon: null,
};
const KINDS = {point: POINT_TYPES, line: LINE_TYPES, curve: CURVE_TYPES};
export const empty = () => ({version: 1, next: 1, objects: []});
export const clone = s => JSON.parse(JSON.stringify(s));
export function add(s, type, props = {}) { const id = 'o' + s.next++; const o = {id, type, name: props.name || id, ...props}; s.objects.push(o); return o; }

export function resolve(state) {
  const results = new Map(), byId = new Map(state.objects.map(o => [o.id, o]));
  function get(id) {
    if (results.has(id)) return results.get(id);
    const o = byId.get(id);
    if (!o) return {error: 'Missing input.'};
    results.set(id, {error: 'Dependency cycle.'});
    let r;
    try {
      const refs = (o.refs || []).map(i => { const x = get(i); if (x.error) throw Error('An input is undefined.'); return x; });
      const P = refs.map(x => x.point);
      switch (o.type) {
        case 'point': r = {point: G.fromLatLon(o.lat, o.lon)}; break;
        case 'on': { const cv = refs[0].curve; r = {point: G.curvePoint(cv, G.clampParam(cv, o.t))}; break; }
        case 'intersect': r = {point: G.intersect(refs[0].curve, refs[1].curve, o.branch)}; break;
        case 'midpoint': r = {point: G.midpoint(P[0], P[1])}; break;
        case 'antipode': r = {point: G.scale(P[0], -1)}; break;
        case 'pole': r = {point: G.scale(refs[0].curve.c, o.branch ? -1 : 1)}; break;
        case 'line': r = {curve: G.greatCircle(P[0], P[1])}; break;
        case 'segment': r = {curve: G.segment(P[0], P[1])}; break;
        case 'circle': r = {curve: G.smallCircle(P[0], P[1])}; break;
        case 'perpendicular': r = G.perpendicular(refs[0].curve, P[1]); break;
        case 'bisector': r = {curve: G.bisector(P[0], P[1])}; break;
        case 'polar': r = {curve: G.polar(P[0])}; break;
        case 'distance': r = {measurement: G.distance(P[0], P[1]), ends: P}; break;
        case 'angle': r = {measurement: G.angle(...P), arc: G.angleArc(...P)}; break;
        case 'triangle': r = {stats: G.triangle(...P), vertices: P}; break;
        case 'polygon': r = {stats: G.polygon(P), vertices: P}; break;
        default: throw Error('Unknown object type.');
      }
    } catch (e) { r = {error: e.message}; }
    results.set(id, r);
    return r;
  }
  for (const o of state.objects) get(o.id);
  return results;
}

// Renderer-independent drawing data: sampled 3D polylines, fill triangles and anchored marks.
export function shape(o, r) {
  const s = {lines: [], fill: null, marks: [], feet: []};
  if (!r || r.error) return s;
  if (r.curve) s.lines.push({pts: G.sampleCurve(r.curve)});
  if (r.foot) s.feet.push(r.foot);
  if (o.type === 'distance') {
    const [a, b] = r.ends;
    if (r.measurement > 1e-7 && Math.PI - r.measurement > 1e-7) {
      s.lines.push({pts: G.sampleCurve(G.segment(a, b)), dash: true});
      s.marks.push({v: G.midpoint(a, b), kind: 'distance', value: r.measurement});
    } else s.marks.push({v: a, kind: 'distance', value: r.measurement});
  }
  if (o.type === 'angle') {
    const arc = r.arc, outer = G.makeCurve(arc.c, arc.r * 1.9, arc.u, arc.t0, arc.t1);
    s.lines.push({pts: G.sampleCurve(arc, .2 * G.DEG), thin: true});
    s.marks.push({v: G.curvePoint(outer, (arc.t0 + arc.t1) / 2), kind: 'angle', value: r.measurement});
  }
  if (r.vertices) {
    const v = r.vertices;
    v.forEach((p, i) => s.lines.push({pts: G.sampleCurve(G.segment(p, v[(i + 1) % v.length]))}));
    try { s.fill = G.polygonMesh(v); } catch { s.fill = null; }
  }
  return s;
}

export function cascade(state, id) {
  const doomed = new Set([id]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const o of state.objects) if (!doomed.has(o.id) && (o.refs || []).some(r => doomed.has(r))) { doomed.add(o.id); changed = true; }
  }
  state.objects = state.objects.filter(o => !doomed.has(o.id));
  return doomed.size;
}

export function validate(data) {
  if (!data || data.version !== 1 || !Number.isSafeInteger(data.next) || data.next < 1 || !Array.isArray(data.objects) || data.objects.length > 2000) throw Error('Unsupported or invalid construction file.');
  const ids = new Map();
  let highest = 0;
  for (const o of data.objects) {
    if (!o || typeof o.id !== 'string' || !/^o[1-9]\d*$/.test(o.id) || ids.has(o.id) || !TYPES.includes(o.type) || typeof o.name !== 'string' || o.name.length > 100) throw Error('Invalid object or duplicate ID.');
    ids.set(o.id, o);
    highest = Math.max(highest, Number(o.id.slice(1)));
    if (o.type === 'point' && !G.validLatLon(o)) throw Error('Invalid point coordinates.');
    if (o.type === 'on' && !Number.isFinite(o.t)) throw Error('Invalid constraint parameter.');
    if (PAIRED.includes(o.type) && ![0, 1].includes(o.branch)) throw Error('Invalid branch.');
  }
  if (data.next <= highest) throw Error('ID counter would collide with existing objects.');
  const seen = new Set(), active = new Set();
  function visit(o) {
    if (active.has(o.id)) throw Error('Construction contains a dependency cycle.');
    if (seen.has(o.id)) return;
    active.add(o.id);
    const refs = o.refs || [];
    if (!Array.isArray(refs) || refs.some(id => !ids.has(id))) throw Error('Dangling object reference.');
    const spec = INPUTS[o.type] || Array(Math.max(3, refs.length)).fill('point');
    if (refs.length !== spec.length || refs.length < (o.type === 'polygon' ? 3 : 0)) throw Error('Invalid number of inputs.');
    refs.forEach((id, i) => {
      const input = ids.get(id);
      if (!KINDS[spec[i]].includes(input.type)) throw Error(`Expected ${spec[i]} input.`);
      visit(input);
    });
    active.delete(o.id);
    seen.add(o.id);
  }
  data.objects.forEach(visit);
  return clone(data);
}

export class History {
  constructor(state = empty()) { this.state = state; this.past = []; this.future = []; }
  commit(before) { if (JSON.stringify(before) === JSON.stringify(this.state)) return; this.past.push(clone(before)); if (this.past.length > 80) this.past.shift(); this.future = []; }
  undo() { if (!this.past.length) return false; this.future.push(clone(this.state)); this.state = this.past.pop(); return true; }
  redo() { if (!this.future.length) return false; this.past.push(clone(this.state)); this.state = this.future.pop(); return true; }
}

// An octant-like triangle: nearly three right angles, so its excess is close to π/2.
export function demo() {
  const s = empty();
  const a = add(s, 'point', {lat: 72, lon: 18, name: 'A'}), b = add(s, 'point', {lat: 4, lon: -24, name: 'B'}), c = add(s, 'point', {lat: 2, lon: 66, name: 'C'});
  add(s, 'triangle', {refs: [a.id, b.id, c.id], name: 'Triangle ABC'});
  return s;
}
