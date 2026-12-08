import assert from 'node:assert/strict';
import * as G from './geometry.js';
import * as P from './projections.js';
import * as S from './state.js';
let checks = 0;
function close(a, b, tol = 1e-7, msg = '') { assert.ok(Math.abs(a - b) < tol, `${msg} ${a} ≠ ${b}`); checks++; }
const onCurve = (p, cv) => Math.abs(G.distance(p, cv.c) - cv.r);
const ll = (lat, lon) => G.fromLatLon(lat, lon);

// Coordinates and distance.
for (const [lat, lon] of [[0, 0], [45, 120], [-33.5, -70.2], [89.9, 10]]) {
  const q = G.toLatLon(ll(lat, lon)); close(q.lat, lat, 1e-9); close(q.lon, lon, 1e-9);
}
close(G.distance(ll(0, 0), ll(0, 90)), Math.PI / 2);
close(G.distance(ll(0, 0), ll(0, 180)), Math.PI);
close(G.distance(ll(10, 20), ll(10, 20)), 0);
close(G.wrapLon(190), -170); close(G.wrapLon(-180), -180);

// Great circles, segments, midpoints, perpendiculars, bisectors, poles, intersections.
const cases = [[ll(10, 20), ll(-30, 80), ll(40, -10)], [ll(0, 0), ll(0, 90), ll(60, 45)], [ll(70, 10), ll(-5, 170), ll(-40, -100)]];
for (const [a, b, p] of cases) {
  const g = G.greatCircle(a, b), seg = G.segment(a, b), m = G.midpoint(a, b);
  close(onCurve(a, g), 0); close(onCurve(b, g), 0); close(onCurve(m, g), 0);
  close(G.distance(a, m), G.distance(m, b));
  const end = G.curvePoint(seg, seg.t1); close(G.distance(end, b), 0, 1e-9, 'segment end');
  const perp = G.perpendicular(g, p);
  close(G.dot(perp.curve.c, g.c), 0); close(onCurve(p, perp.curve), 0); close(onCurve(perp.foot, g), 0); close(onCurve(perp.foot, perp.curve), 0);
  const bis = G.bisector(a, b);
  for (let t = 0; t < 6; t++) { const q = G.curvePoint(bis, t); close(G.distance(q, a), G.distance(q, b)); }
  const x = G.intersect(g, perp.curve, 0), y = G.intersect(g, perp.curve, 1);
  close(onCurve(x, g), 0); close(onCurve(x, perp.curve), 0); close(G.distance(x, y), Math.PI);
  const polar = G.polar(p); close(G.distance(G.curvePoint(polar, 1.3), p), Math.PI / 2);
  close(G.angle(G.curvePoint(g, G.curveParam(g, x) + .3), x, G.curvePoint(perp.curve, G.curveParam(perp.curve, x) + .3)), Math.PI / 2, 1e-7, 'right angle at intersection');
  const cv = G.smallCircle(p, a);
  for (let t = 0; t < 6; t++) close(G.distance(G.curvePoint(cv, t), p), G.distance(p, a));
  close(G.distance(G.curvePoint(cv, 0), a), 0, 1e-9);
}
assert.throws(() => G.greatCircle(ll(0, 0), ll(0, 180))); assert.throws(() => G.midpoint(ll(0, 0), ll(0, 180)));
assert.throws(() => G.perpendicular(G.greatCircle(ll(0, 0), ll(0, 90)), [0, 0, 1])); checks += 3;
// Clamping on arcs.
const arc = G.segment(ll(0, 0), ll(0, 40));
close(G.clampParam(arc, .2), .2); close(G.clampParam(arc, -.1), 0); close(G.clampParam(arc, 1), arc.t1);

// Octant triangle: three right angles, area π/2. Girard's theorem and the polygon formula agree.
const oct = G.triangle([1, 0, 0], [0, 1, 0], [0, 0, 1]);
oct.angles.forEach(a => close(a, Math.PI / 2)); close(oct.area, Math.PI / 2); oct.sides.forEach(s => close(s, Math.PI / 2));
close(G.polygon([[1, 0, 0], [0, 1, 0], [0, 0, 1]]).area, Math.PI / 2);
close(G.polygon([[0, 0, 1], [0, 1, 0], [1, 0, 0]]).area, Math.PI / 2, 1e-7, 'reverse orientation');
// Spherical cap square around the north pole: 4 vertices at lat 45.
const sq = [0, 90, 180, 270].map(l => ll(45, l)), sqStats = G.polygon(sq);
const tri1 = G.triangle(sq[0], sq[1], sq[2]), tri2 = G.triangle(sq[0], sq[2], sq[3]);
close(sqStats.area, tri1.area + tri2.area, 1e-9);
// Non-convex polygon area equals the sum of a triangulation.
const nc = [ll(0, 0), ll(0, 40), ll(30, 40), ll(10, 20), ll(30, 0)];
close(G.polygon(nc).area, G.triangle(nc[0], nc[1], nc[3]).area + G.triangle(nc[1], nc[2], nc[3]).area + G.triangle(nc[0], nc[3], nc[4]).area, 1e-9);
// The mesh covers the polygon: summed spherical triangle areas match.
const meshArea = pts => G.polygonMesh(pts).reduce((s, [a, b, c]) => s + 2 * Math.atan2(Math.abs(G.dot(a, G.cross(b, c))), 1 + G.dot(a, b) + G.dot(b, c) + G.dot(c, a)), 0);
close(meshArea(nc), G.polygon(nc).area, 1e-6); close(meshArea([[1, 0, 0], [0, 1, 0], [0, 0, 1]]), Math.PI / 2, 1e-6);
assert.throws(() => G.triangle(ll(0, 0), ll(0, 30), ll(0, 70)));
assert.throws(() => G.polygon([ll(0, 0), ll(20, 20), ll(0, 20), ll(20, 0)])); checks += 2;
// Angle arc spans the angle.
const arcA = G.angleArc(ll(0, 30), ll(0, 0), ll(30, 0)); close(arcA.t1 - arcA.t0, Math.PI / 2);
assert.ok(G.distance(G.curvePoint(arcA, arcA.t1), G.tangent(ll(0, 0), ll(30, 0))) < G.distance(G.curvePoint(arcA, 0), G.tangent(ll(0, 0), ll(30, 0)))); checks++;

// Projections: forward/inverse round trips and characteristic properties.
const F = P.frame(25, -40);
for (const [key, proj] of Object.entries(P.PROJECTIONS)) {
  for (const [lat, lon] of [[25, -40], [30, -20], [-10, 10], [60, -100], [-50, -70]]) {
    const v = ll(lat, lon), q = proj.forward(P.local(v, F));
    if (!q) continue;
    const back = proj.inverse(q.x, q.y);
    assert.ok(back, key + ' inverse'); close(G.distance(P.global(back, F), v), 0, 1e-8, key);
  }
  const c = proj.forward(P.local(F.c, F)); close(Math.hypot(c.x, c.y), 0, 1e-12, key + ' centre');
}
const AZ = P.PROJECTIONS;
assert.equal(AZ.orthographic.forward(P.local(G.scale(F.c, -1), F)), null); checks++;
// Equidistant: radius equals distance from centre. Gnomonic: great circle stays straight.
const v1 = ll(-20, 30); const q1 = AZ.equidistant.forward(P.local(v1, F)); close(Math.hypot(q1.x, q1.y), G.distance(v1, F.c));
const gl = G.greatCircle(ll(20, -50), ll(40, -20));
const gpts = G.sampleCurve(gl).map(v => AZ.gnomonic.forward(P.local(v, F))).filter(Boolean);
const [g0, g1] = [gpts[0], gpts.at(-1)];
for (const q of gpts) close((g1.x - g0.x) * (q.y - g0.y) - (g1.y - g0.y) * (q.x - g0.x), 0, 1e-6, 'gnomonic straight');
// Stereographic maps a small circle to a circle (equal distances to the image centre).
const sc = G.smallCircle(ll(30, -30), ll(40, -30)), sq2 = G.sampleCurve(sc).map(v => AZ.stereographic.forward(P.local(v, F)));
const cx = (Math.min(...sq2.map(q => q.x)) + Math.max(...sq2.map(q => q.x))) / 2, cy = (Math.min(...sq2.map(q => q.y)) + Math.max(...sq2.map(q => q.y))) / 2;
const radii = sq2.map(q => Math.hypot(q.x - cx, q.y - cy)); close(Math.max(...radii) - Math.min(...radii), 0, 2e-4, 'stereographic circle');
// Mollweide/Lambert equal area: a small square's image area ∝ cos(lat), compared at two latitudes.
for (const key of ['mollweide', 'lambert']) {
  const F0 = P.frame(0, 0), h = .01;
  const cellArea = lat => { const p = [[lat, 0], [lat, h], [lat + h, h], [lat + h, 0]].map(([a, b]) => AZ[key].forward(P.local(ll(a, b), F0))); return Math.abs(p.reduce((s, q, i) => s + q.x * p[(i + 1) % 4].y - q.y * p[(i + 1) % 4].x, 0) / 2); };
  close(cellArea(60) / cellArea(10), Math.cos(60 * G.DEG) / Math.cos(10 * G.DEG), 1e-3, key + ' equal area');
}

// Path splitting: a great circle in equirectangular splits at the seam with no long chords;
// an orthographic projection shows exactly the visible half.
const F0 = P.frame(0, 0), eq = G.greatCircle(ll(30, 0), ll(-20, 120));
const pieces = P.projectPath(G.sampleCurve(eq), AZ.equirectangular, F0);
assert.equal(pieces.length, 1); checks++; // one seam crossing: a single wave from −π to π
for (const part of pieces) for (let i = 1; i < part.length; i++) assert.ok(Math.hypot(part[i].x - part[i - 1].x, part[i].y - part[i - 1].y) < .1);
{ const xs = pieces[0].map(q => q.x); assert.ok(Math.max(...xs) > Math.PI - 1e-4 && Math.min(...xs) < -Math.PI + 1e-4); } checks += 2;
const small = P.projectPath(G.sampleCurve(G.smallCircle(ll(0, 180), ll(10, 180))), AZ.equirectangular, F0); assert.equal(small.length, 2); checks++; // a circle on the seam splits in two
const ortho = P.projectPath(G.sampleCurve(G.greatCircle(ll(0, 0), ll(0, 90))), AZ.orthographic, P.frame(0, 45));
assert.equal(ortho.length, 1); close(Math.hypot(ortho[0][0].x, ortho[0][0].y), 1, 1e-6); close(Math.hypot(ortho[0].at(-1).x, ortho[0].at(-1).y), 1, 1e-6);
const merc = P.projectPath(G.sampleCurve(G.greatCircle(ll(0, 0), ll(80, 0))), AZ.mercator, F0);
assert.ok(merc.length >= 2); for (const part of merc) for (const q of part) assert.ok(Math.abs(q.y) <= AZ.mercator.fwd(0, 85 * G.DEG).y + 1e-9); checks += 2;

// Construction graph: resolution, degeneracy and recovery, validation, cascade and undo.
let state = S.empty();
const a = S.add(state, 'point', {lat: 0, lon: 0, name: 'A'}), b = S.add(state, 'point', {lat: 0, lon: 60, name: 'B'}), c = S.add(state, 'point', {lat: 50, lon: 30, name: 'C'});
const l = S.add(state, 'line', {refs: [a.id, b.id]}), pp = S.add(state, 'perpendicular', {refs: [l.id, c.id]});
const x0 = S.add(state, 'intersect', {refs: [l.id, pp.id], branch: 0}), on = S.add(state, 'on', {refs: [l.id], t: 1});
const tri = S.add(state, 'triangle', {refs: [a.id, b.id, c.id]}), pole = S.add(state, 'pole', {refs: [l.id], branch: 0});
let res = S.resolve(state);
close(Math.abs(G.dot(res.get(x0.id).point, ll(0, 30))), 1, 1e-9); close(G.toLatLon(res.get(pole.id).point).lat, 90, 1e-9);
assert.ok(res.get(tri.id).stats.area > 0); checks++;
b.lon = 180; res = S.resolve(state); assert.ok(res.get(l.id).error); assert.ok(res.get(pp.id).error && res.get(on.id).error); checks += 2;
b.lon = 60; res = S.resolve(state); assert.ok(!res.get(pp.id).error && !res.get(on.id).error); checks++;
c.lat = 90; res = S.resolve(state); assert.match(res.get(pp.id).error, /pole/); c.lat = 50; checks++;
const sh = S.shape(tri, S.resolve(state).get(tri.id)); assert.equal(sh.lines.length, 3); assert.ok(sh.fill.length > 10); checks += 2;
assert.deepEqual(S.validate(JSON.parse(JSON.stringify(state))), state); checks++;
const broken = S.clone(state); broken.objects[3].refs[0] = 'o999'; assert.throws(() => S.validate(broken), /Dangling/);
const wrongKind = S.clone(state); wrongKind.objects[4].refs[0] = a.id; assert.throws(() => S.validate(wrongKind), /Expected/);
const cyc = S.empty(); S.add(cyc, 'on', {refs: ['o2'], t: 1}); S.add(cyc, 'line', {refs: ['o1', 'o1']}); assert.throws(() => S.validate(cyc));
const badLat = S.clone(state); badLat.objects[0].lat = 95; assert.throws(() => S.validate(badLat));
const badNext = S.clone(state); badNext.next = 2; assert.throws(() => S.validate(badNext), /collide/); checks += 5;
const hist = new S.History(S.clone(state)), before = S.clone(hist.state);
const n = S.cascade(hist.state, a.id); hist.commit(before);
assert.equal(n, 7); assert.ok(hist.state.objects.some(o => o.id === c.id)); hist.undo(); assert.deepEqual(hist.state, before); hist.redo(); assert.equal(hist.state.objects.length, 2); checks += 4;
assert.ok(S.validate(S.demo())); assert.ok(!S.resolve(S.demo()).get('o4').error); checks += 2;
console.log(`Passed ${checks} sphere geometry, projection and graph assertions.`);
