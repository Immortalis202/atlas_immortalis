// Map projections of the unit sphere. A projection works in a local frame centred on
// (lat0, lon0): X points east, Y north, Z toward the centre. Oblique azimuthal views use the
// full frame; cylindrical views use the normal aspect (lat0 = 0) and only rotate in longitude.
import * as G from './geometry.js';
const {DEG} = G;

export function frame(lat0, lon0) {
  const f = lat0 * DEG, l = lon0 * DEG, cf = Math.cos(f), sf = Math.sin(f), cl = Math.cos(l), sl = Math.sin(l);
  return {c: [cf * cl, cf * sl, sf], e: [-sl, cl, 0], n: [-sf * cl, -sf * sl, cf]};
}
export const local = (v, F) => [G.dot(v, F.e), G.dot(v, F.n), G.dot(v, F.c)];
export const global = (L, F) => [0, 1, 2].map(i => L[0] * F.e[i] + L[1] * F.n[i] + L[2] * F.c[i]);

function azimuthal(o) {
  return {
    ...o, family: 'azimuthal',
    forward([X, Y, Z]) {
      const s = Math.hypot(X, Y), rho = Math.atan2(s, Z);
      if (rho > o.maxRho + 1e-12) return null;
      if (s < 1e-15) return {x: 0, y: 0};
      const R = o.radial(rho);
      return {x: R * X / s, y: R * Y / s};
    },
    inverse(x, y) {
      const R = Math.hypot(x, y), rho = o.inv(R);
      if (!(rho >= 0 && rho <= o.maxRho)) return null;
      if (R < 1e-15) return [0, 0, 1];
      const s = Math.sin(rho);
      return [s * x / R, s * y / R, Math.cos(rho)];
    },
    outline() {
      const R = o.radial(o.maxRho);
      return Array.from({length: 241}, (_, i) => ({x: R * Math.cos(G.TAU * i / 240), y: R * Math.sin(G.TAU * i / 240)}));
    },
  };
}
function cylindrical(o) {
  return {
    ...o, family: 'cylindrical',
    forward([X, Y, Z]) {
      const lat = Math.asin(G.clamp1(Y));
      if (Math.abs(lat) > o.maxLat + 1e-12) return null;
      return o.fwd(Math.atan2(X, Z), lat);
    },
    inverse(x, y) {
      const q = o.inv(x, y);
      if (!q || !(Math.abs(q.lon) <= Math.PI) || !(Math.abs(q.lat) <= o.maxLat)) return null;
      const c = Math.cos(q.lat);
      return [c * Math.sin(q.lon), Math.sin(q.lat), c * Math.cos(q.lon)];
    },
    // The antimeridian of the centre is cut open.
    seam: (A, B) => Math.abs(Math.atan2(A[0], A[2]) - Math.atan2(B[0], B[2])) > Math.PI,
    outline() {
      const pts = [];
      for (let i = 0; i <= 120; i++) pts.push(o.fwd(-Math.PI, -o.maxLat + 2 * o.maxLat * i / 120));
      for (let i = 0; i <= 120; i++) pts.push(o.fwd(Math.PI, o.maxLat - 2 * o.maxLat * i / 120));
      pts.push(pts[0]);
      return pts;
    },
  };
}
function mollweideTheta(lat) {
  if (Math.abs(lat) > Math.PI / 2 - 1e-10) return Math.sign(lat) * Math.PI / 2;
  let t = lat;
  const k = Math.PI * Math.sin(lat);
  for (let i = 0; i < 40; i++) {
    const d = (2 * t + Math.sin(2 * t) - k) / (2 + 2 * Math.cos(2 * t));
    t -= d;
    if (Math.abs(d) < 1e-13) break;
  }
  return t;
}
const SQ2 = Math.SQRT2;
export const PROJECTIONS = {
  orthographic: azimuthal({name: 'Orthographic', property: 'Perspective from infinity · one hemisphere', radial: Math.sin, inv: R => R <= 1 ? Math.asin(R) : NaN, maxRho: Math.PI / 2, half: [1.06, 1.06]}),
  stereographic: azimuthal({name: 'Stereographic', property: 'Conformal · circles stay circles', radial: r => 2 * Math.tan(r / 2), inv: R => 2 * Math.atan(R / 2), maxRho: 160 * DEG, half: [2.3, 2.3], open: true}),
  gnomonic: azimuthal({name: 'Gnomonic', property: 'Great circles become straight lines', radial: Math.tan, inv: Math.atan, maxRho: 78 * DEG, half: [2, 2], open: true}),
  lambert: azimuthal({name: 'Lambert azimuthal equal-area', property: 'Equal-area · the whole sphere in a disk', radial: r => 2 * Math.sin(r / 2), inv: R => R <= 2 ? 2 * Math.asin(R / 2) : NaN, maxRho: Math.PI - .004, half: [2.05, 2.05]}),
  equidistant: azimuthal({name: 'Azimuthal equidistant', property: 'True distance and bearing from the centre', radial: r => r, inv: R => R, maxRho: Math.PI - .004, half: [3.2, 3.2]}),
  equirectangular: cylindrical({name: 'Equirectangular', property: 'Plate carrée · equally spaced parallels', fwd: (lon, lat) => ({x: lon, y: lat}), inv: (x, y) => ({lon: x, lat: y}), maxLat: Math.PI / 2, half: [3.2, 1.62]}),
  mercator: cylindrical({name: 'Mercator', property: 'Conformal cylinder · rhumb lines straight · cut at ±85°', fwd: (lon, lat) => ({x: lon, y: Math.log(Math.tan(Math.PI / 4 + lat / 2))}), inv: (x, y) => ({lon: x, lat: Math.atan(Math.sinh(y))}), maxLat: 85 * DEG, half: [3.2, 3.2]}),
  mollweide: cylindrical({name: 'Mollweide', property: 'Equal-area pseudocylinder', maxLat: Math.PI / 2, half: [2.9, 1.48],
    fwd: (lon, lat) => { const t = mollweideTheta(lat); return {x: 2 * SQ2 / Math.PI * lon * Math.cos(t), y: SQ2 * Math.sin(t)}; },
    inv: (x, y) => {
      if (Math.abs(y) > SQ2) return null;
      const t = Math.asin(y / SQ2), c = Math.cos(t);
      return {lon: c < 1e-12 ? 0 : Math.PI * x / (2 * SQ2 * c), lat: Math.asin(G.clamp1((2 * t + Math.sin(2 * t)) / Math.PI))};
    }}),
};
PROJECTIONS.mollweide.outline = () => Array.from({length: 241}, (_, i) => ({x: 2 * SQ2 * Math.cos(G.TAU * i / 240), y: SQ2 * Math.sin(G.TAU * i / 240)}));

// Project a dense 3D polyline. Returns separate 2D pieces, split exactly where the curve
// leaves the projection's domain or crosses its seam, so no chord spans a cut.
export function projectPath(points, P, F, jump = 1.5) {
  const out = [];
  let cur = [], prev = null, prevQ = null;
  const fwd = v => P.forward(local(v, F));
  const mid = (a, b) => G.unit(G.add(a, b));
  for (const v of points) {
    const q = fwd(v);
    if (prev) {
      if (prevQ && !q) {
        let lo = prev, hi = v;
        for (let i = 0; i < 22; i++) { const m = mid(lo, hi); if (fwd(m)) lo = m; else hi = m; }
        cur.push(fwd(lo)); out.push(cur); cur = [];
      } else if (!prevQ && q) {
        let lo = prev, hi = v;
        for (let i = 0; i < 22; i++) { const m = mid(lo, hi); if (fwd(m)) hi = m; else lo = m; }
        cur = [fwd(hi)];
      } else if (prevQ && q) {
        if (P.seam && P.seam(local(prev, F), local(v, F))) {
          let lo = prev, hi = v;
          for (let i = 0; i < 22; i++) { const m = mid(lo, hi); if (P.seam(local(lo, F), local(m, F))) hi = m; else lo = m; }
          const a = fwd(lo), b = fwd(hi);
          if (a) cur.push(a);
          out.push(cur); cur = b ? [b] : [];
        } else if (Math.hypot(q.x - prevQ.x, q.y - prevQ.y) > jump) { out.push(cur); cur = []; }
      }
    }
    if (q) cur.push(q);
    prev = v; prevQ = q;
  }
  out.push(cur);
  // A closed curve whose start is visible: join the last piece to the first.
  if (out.length > 1 && points.length > 2 && G.distance(points[0], points.at(-1)) < 1e-9 && fwd(points[0]) && out[0].length && out.at(-1).length) {
    const first = out[0][0], last = out.at(-1).at(-1);
    if (Math.hypot(first.x - last.x, first.y - last.y) < 1e-9) out[0] = out.pop().concat(out[0].slice(1));
  }
  return out.filter(p => p.length > 1);
}
// True when a small spherical triangle maps without crossing a cut.
export function projectTriangle(tri, P, F, jump = 1.5) {
  const L = tri.map(v => local(v, F)), q = L.map(v => P.forward(v));
  if (q.some(p => !p)) return null;
  for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3;
    if (P.seam && P.seam(L[i], L[j])) return null;
    if (Math.hypot(q[i].x - q[j].x, q[i].y - q[j].y) > jump) return null;
  }
  return q;
}
