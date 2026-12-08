// Pure spherical geometry on the unit sphere (curvature +1).
// Points are unit vectors [x, y, z]; z points to the north pole, x to (lat 0, lon 0).
export const TAU = 2 * Math.PI, DEG = Math.PI / 180, EARTH_KM = 6371.0088;
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const add = (a, b, s = 1) => [a[0] + s * b[0], a[1] + s * b[1], a[2] + s * b[2]];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const norm = a => Math.hypot(a[0], a[1], a[2]);
export const clamp1 = x => Math.max(-1, Math.min(1, x));
export function unit(a, message = 'Undefined direction.') {
  const n = norm(a);
  if (!(n > 1e-10)) throw Error(message);
  return scale(a, 1 / n);
}

export function fromLatLon(lat, lon) {
  const p = lat * DEG, l = lon * DEG;
  return [Math.cos(p) * Math.cos(l), Math.cos(p) * Math.sin(l), Math.sin(p)];
}
export function toLatLon(v) {
  return {lat: Math.asin(clamp1(v[2])) / DEG, lon: Math.atan2(v[1], v[0]) / DEG};
}
export const wrapLon = lon => ((lon + 180) % 360 + 360) % 360 - 180;
export const validLatLon = p => !!p && Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 360;
export const distance = (a, b) => Math.atan2(norm(cross(a, b)), dot(a, b));
export function anyPerp(c) {
  return unit(cross(Math.abs(c[2]) < .9 ? [0, 0, 1] : [1, 0, 0], c));
}

// A circle on the sphere: centre c, angular radius r, tangent basis u ⟂ c and w = c × u.
// Great circles have r = π/2 (c is then the pole). [t0, t1] restricts the curve to an arc.
export function makeCurve(c, r, u, t0 = 0, t1 = TAU) {
  return {c, r, u, w: cross(c, u), t0, t1, closed: t1 - t0 >= TAU - 1e-12};
}
export function curvePoint(cv, t) {
  const s = Math.sin(cv.r), k = Math.cos(cv.r), ct = Math.cos(t), st = Math.sin(t);
  return [0, 1, 2].map(i => k * cv.c[i] + s * (ct * cv.u[i] + st * cv.w[i]));
}
export const curveParam = (cv, p) => Math.atan2(dot(p, cv.w), dot(p, cv.u));
// Map a parameter onto the arc, snapping to the nearer end when it lies outside.
export function clampParam(cv, t) {
  if (cv.closed) return t;
  const s = ((t - cv.t0) % TAU + TAU) % TAU, span = cv.t1 - cv.t0;
  if (s <= span) return cv.t0 + s;
  return s - span < TAU - s ? cv.t1 : cv.t0;
}
export function sampleCurve(cv, step = .5 * DEG) {
  const span = cv.t1 - cv.t0, n = Math.max(24, Math.min(2400, Math.ceil(span * Math.max(Math.sin(cv.r), .04) / step)));
  return Array.from({length: n + 1}, (_, i) => curvePoint(cv, cv.t0 + span * i / n));
}
export const isGreat = cv => Math.abs(cv.r - Math.PI / 2) < 1e-12;

export function greatCircle(a, b) {
  return makeCurve(unit(cross(a, b), 'The points must be distinct and not antipodal.'), Math.PI / 2, a);
}
export function segment(a, b) {
  const n = unit(cross(a, b), 'A segment needs distinct, non-antipodal endpoints.');
  return makeCurve(n, Math.PI / 2, a, 0, distance(a, b));
}
export function midpoint(a, b) { return unit(add(a, b), 'Antipodal points have no unique midpoint.'); }
export function smallCircle(c, p) {
  const r = distance(c, p);
  if (r < 1e-7) throw Error('Circle needs a positive radius.');
  if (Math.PI - r < 1e-7) throw Error('A circle through the antipode of its centre is a single point.');
  return makeCurve(c, r, unit(add(p, c, -dot(p, c))));
}
// Great circle through p meeting the line at right angles; the foot is the nearer intersection.
export function perpendicular(line, p) {
  const n = line.c, m = unit(cross(n, p), 'The point is a pole of the line: every great circle through it is perpendicular.');
  const foot = unit(add(p, n, -dot(p, n)));
  return {curve: makeCurve(m, Math.PI / 2, foot), foot};
}
// Locus of points equidistant from a and b.
export function bisector(a, b) {
  const c = unit(add(a, b, -1), 'Choose two distinct points.'), s = add(a, b);
  return makeCurve(c, Math.PI / 2, norm(s) > 1e-9 ? unit(s) : anyPerp(c));
}
export function polar(p) { return makeCurve(p, Math.PI / 2, anyPerp(p)); }
export function intersect(l1, l2, branch) {
  const v = unit(cross(l1.c, l2.c), 'The great circles coincide.');
  return branch ? scale(v, -1) : v;
}
export function tangent(b, a) {
  return unit(add(a, b, -dot(a, b)), 'Angle sides need points distinct from the vertex and its antipode.');
}
export const angle = (a, b, c) => Math.acos(clamp1(dot(tangent(b, a), tangent(b, c))));
// Small arc around vertex b sweeping from side ba to side bc.
export function angleArc(a, b, c, eps = 7 * DEG) {
  const u = tangent(b, a), v = tangent(b, c), size = angle(a, b, c);
  return dot(cross(b, u), v) >= 0 ? makeCurve(b, eps, u, 0, size) : makeCurve(b, eps, v, 0, size);
}
export function triangle(a, b, c) {
  const sides = [distance(b, c), distance(c, a), distance(a, b)];
  const angles = [angle(b, a, c), angle(a, b, c), angle(a, c, b)];
  const area = angles.reduce((s, v) => s + v, 0) - Math.PI;
  if (area < 1e-8) throw Error('Triangle vertices must not lie on one great circle.');
  return {sides, angles, area, perimeter: sides.reduce((s, v) => s + v, 0)};
}

// Gnomonic chart about the vertex centroid: geodesic edges become straight chords.
function chart(points) {
  const m = unit(points.reduce((s, p) => add(s, p), [0, 0, 0]), 'Polygon must lie within an open hemisphere.');
  if (points.some(p => dot(p, m) < .02)) throw Error('Polygon must lie within an open hemisphere.');
  const e = anyPerp(m), n = cross(m, e);
  return {
    to: p => { const z = dot(p, m); return {x: dot(p, e) / z, y: dot(p, n) / z}; },
    from: q => unit(add(m, add(scale(e, q.x), scale(n, q.y)))),
  };
}
const orient = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
const signedArea = k => k.reduce((s, p, i) => s + p.x * k[(i + 1) % k.length].y - p.y * k[(i + 1) % k.length].x, 0) / 2;
function assertSimple(k) {
  for (let i = 0; i < k.length; i++) for (let j = i + 1; j < k.length; j++) {
    if (j === i + 1 || (i === 0 && j === k.length - 1)) continue;
    const a = k[i], b = k[(i + 1) % k.length], c = k[j], d = k[(j + 1) % k.length];
    if (orient(a, b, c) * orient(a, b, d) <= 0 && orient(c, d, a) * orient(c, d, b) <= 0) throw Error('Polygon must be simple with distinct vertices.');
  }
}
// Area of a simple polygon from its angle excess: Σ interior angles − (n − 2)π.
export function polygon(points) {
  if (points.length < 3) throw Error('A polygon needs at least three vertices.');
  const k = points.map(chart(points).to);
  assertSimple(k);
  const sign = Math.sign(signedArea(k));
  if (!sign) throw Error('Polygon has zero area.');
  let sum = 0;
  for (let i = 0; i < k.length; i++) {
    const prev = (i + k.length - 1) % k.length, next = (i + 1) % k.length;
    let a = angle(points[prev], points[i], points[next]);
    if (sign * orient(k[prev], k[i], k[next]) < 0) a = TAU - a;
    sum += a;
  }
  const area = sum - (points.length - 2) * Math.PI;
  if (area < 1e-8) throw Error('Polygon has zero area.');
  return {area, perimeter: points.reduce((s, p, i) => s + distance(p, points[(i + 1) % points.length]), 0)};
}
// Triangulated fill of a simple polygon on the sphere, as triples of unit vectors.
export function polygonMesh(points, maxEdge = 3 * DEG) {
  const C = chart(points), k = points.map(C.to), sign = Math.sign(signedArea(k)) || 1;
  const idx = k.map((_, i) => i), tris = [];
  const inside = (p, a, b, c) => sign * orient(a, b, p) >= 0 && sign * orient(b, c, p) >= 0 && sign * orient(c, a, p) >= 0;
  for (let guard = 0; idx.length > 3 && guard < 5000; guard++) {
    let clipped = false;
    for (let i = 0; i < idx.length; i++) {
      const a = idx[(i + idx.length - 1) % idx.length], b = idx[i], c = idx[(i + 1) % idx.length];
      if (sign * orient(k[a], k[b], k[c]) <= 1e-14) continue;
      if (idx.some(j => j !== a && j !== b && j !== c && inside(k[j], k[a], k[b], k[c]))) continue;
      tris.push([a, b, c]); idx.splice(i, 1); clipped = true; break;
    }
    if (!clipped) break;
  }
  if (idx.length === 3) tris.push(idx.slice());
  const out = [];
  for (const [ia, ib, ic] of tris) {
    const [a, b, c] = [k[ia], k[ib], k[ic]];
    const size = Math.max(distance(points[ia], points[ib]), distance(points[ib], points[ic]), distance(points[ic], points[ia]));
    const n = Math.max(1, Math.min(32, Math.ceil(size / maxEdge)));
    const at = (i, j) => C.from({x: a.x + (b.x - a.x) * i / n + (c.x - a.x) * j / n, y: a.y + (b.y - a.y) * i / n + (c.y - a.y) * j / n});
    for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) {
      out.push([at(i, j), at(i + 1, j), at(i, j + 1)]);
      if (i + j < n - 1) out.push([at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]);
    }
  }
  return out;
}

// Reference grid and Tissot indicatrices, as sampled 3D polylines.
export function graticule(step = 15) {
  const lines = [];
  for (let lon = -180; lon < 180; lon += step)
    lines.push({pts: Array.from({length: 181}, (_, i) => fromLatLon(-90 + i, lon)), major: lon === 0});
  for (let lat = -90 + step; lat < 90; lat += step)
    lines.push({pts: Array.from({length: 361}, (_, i) => fromLatLon(lat, -180 + i)), major: lat === 0});
  return lines;
}
export function tissot(radius = 4.5 * DEG) {
  const out = [];
  for (const lat of [-60, -30, 0, 30, 60]) for (let lon = -180; lon < 180; lon += 30) {
    const c = fromLatLon(lat, lon);
    out.push(sampleCurve(makeCurve(c, radius, anyPerp(c)), 1.5 * DEG));
  }
  for (const c of [[0, 0, 1], [0, 0, -1]]) out.push(sampleCurve(makeCurve(c, radius, anyPerp(c)), 1.5 * DEG));
  return out;
}
