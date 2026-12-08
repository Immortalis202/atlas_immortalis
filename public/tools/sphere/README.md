# Sphere

Static construction studio for spherical geometry: an orthographic Three.js globe and a synchronized 2D map that can be shown side by side, alone, or hidden (**3D / 3D + map / Map** switch). The page always opens on the 3D globe. Serve the Atlas `public` directory over HTTP (ES modules); there is no build step. Three.js **0.170.0** and OrbitControls are vendored under `vendor/package` with their MIT license, an identical copy of the pseudosphere applet's.

Points are stored as latitude/longitude in degrees on the unit sphere (curvature +1); all geometry is computed on unit vectors in `geometry.js`, and both renderers draw the same sampled 3D polylines.

**Tools:** select/move, point, point on object (great or small circle, slides when dragged), intersection of two great circles (both antipodal points, one action), midpoint, antipode, great circle, segment (minor arc), small circle, perpendicular through a point (foot shown in gold), perpendicular bisector, poles of a line, polar great circle, distance (radians, degrees, km on an Earth-sized sphere), angle, triangle (sides, angles, angle sum, area as angle excess), and simple polygons within a hemisphere.

**Projections:** orthographic, stereographic, gnomonic, Lambert azimuthal equal-area and azimuthal equidistant (centred on any point, oblique aspect); equirectangular, Mercator (cut at ±85°) and Mollweide (normal aspect, rotating in longitude). Curves are split exactly where they leave the projection's domain or cross the antimeridian cut, by bisection on the sphere, so no chord spans a cut. The globe shows the map centre, the domain limit or the cut in lilac. **Follow 3D** keeps the map centre on the camera direction, both ways. Dragging empty map space grabs and rotates the sphere (Shift-drag pans). **Tissot circles** draws identical 4.5° circles on both views to show local distortion.

Completed actions, drags, cascade deletion, imports and New each form one undo step. Dependent objects that become degenerate (antipodal inputs, a point at the pole of its line…) stay listed as undefined and recover. Portable version-1 JSON is validated before replacing the construction. Browser keys: `atlas.sphere.v1` (construction) and `atlas.sphere.view.v1` (view preferences).

Run `node public/tools/sphere/test.mjs` from the Atlas root: coordinate round trips, distances, great/small circles, perpendiculars, bisectors, intersections and right angles, Girard's theorem on the octant, polygon area versus triangulation and fill mesh, forward/inverse round trips of every projection, gnomonic straightness, stereographic circle preservation, equal-area checks for Mollweide and Lambert, seam/visibility splitting, and graph resolution, recovery, validation, cascade and undo.

Local preview: `python -m http.server 8765 --bind 127.0.0.1 --directory public`, then open `http://127.0.0.1:8765/tools/sphere/index.html`.
