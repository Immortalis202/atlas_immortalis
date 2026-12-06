# Pseudosphere

In the Dini explorer, **Show full pseudosphere** switches between one half and both halves. Both patches use the same screw term during the transition; the singular rim is excluded, and the camera fits the selected extent. The toggle retains the current timeline position and playback settings.

Static, offline-ready half-plane construction studio with a synchronized orthographic Three.js surface. Serve the Atlas `public` directory over HTTP (ES modules); no build or runtime dependencies are needed for hosting. Three.js **0.170.0** and OrbitControls are vendored from the npm package under `vendor/package`, with their MIT license.

Points retain unwrapped x and positive y. The map uses the curvature −1 half-plane metric. The surface shows the tractricoid between the singular limiting rim y = 1 and the finite display cutoff y = 12. A full 2π shift in x shares a 3D image but retains a distinct intrinsic identity.

Tools: select/move, free and constrained points, geodesic line/ray/segment, circle, midpoint, distance, angle, triangle statistics, simple polygon area, perpendicular, limiting-parallel pair, and an ultraparallel whose common perpendicular passes through the chosen point. The foot and common perpendicular are shown. Transforms, tangent groups and loci are outside this applet's scope.

Completed actions, point drags, cascade deletion, imports and New each form a single undo step. Cancel discards provisional inputs. Independent points survive deletion of their shapes. Temporarily degenerate dependents remain in the graph and recover when inputs become valid. Portable version-1 JSON is validated before replacement; failed imports preserve work. Automatic browser persistence uses `atlas.pseudosphere.v1`.

Run the pure geometry and graph tests with `node public/tools/pseudosphere/test.mjs` from the Atlas root. These tests cover the embedding metric/period/inverse, vertical distances, midpoint, perpendicular and parallel relations, circles, polygon/triangle area, clipping across the cutoff/rim, lift seam continuity, graph recovery, import validation, constrained points and undo/cascade behavior. They do not assert physical or browser interaction acceptance.

## Dini surface explorer

The **Dini surface** header button opens a separate, nearly fullscreen native modal. It preserves the construction, selection, and pending tool inputs. Its lazily initialized orthographic Three.js viewer has independent orbit/zoom and reset controls. Play moves forward from the current timeline position (Replay restarts at the endpoint), Back animates in reverse, Rewind stops at zero, and the timeline can be scrubbed during playback. Closing pauses playback and cancels its animation frame; reopening reuses the scene and parameters.

The Y-up parameterization is `(a sech(t) cos(u), a(t − tanh(t)) + bu, a sech(t) sin(u))`, with `b = progress × target b`. The angular sweep opens continuously from one turn to the target number of turns. At zero twist the image is the pseudosphere; multiple zero-twist turns overlap. The singular rim is excluded by `t ≥ 0.02`. The live panel reports actual twist, signed pitch `2πb`, curvature `−1/(a²+b²)`, and actual sweep. Changing twist at fixed scale changes the metric and is not an isometry. The studio construction is deliberately independent of this surface exploration.

Run `node public/tools/pseudosphere/dini-test.mjs` for numerical checks of the initial embedding, both pitch signs, unit/orthogonal normals, curvature from finite-difference fundamental forms, timeline sweep, and camera endpoint envelope. Formula reference: [Dini's surface](https://mathworld.wolfram.com/DinisSurface.html).

The footer also exposes the **generating tractrix**, even when the mobile parameter panel is collapsed. Its independent Sweep/Pause button and position slider move the curve across the fixed surface and pause the surface morph. Solid coral shows the visible profile; dashed coral indicates its continuation behind the surface. The checkbox hides it. The normalized angular position is retained when the surface morphs or its parameters change; full mode draws two disconnected tractrix halves sharing the same screw translation `bu`. Curve-only animation reuses the profile geometry and changes a group rotation/translation instead of rebuilding the surface. Closing the explorer pauses both animations. Tests also compare the screw-transformed profile against exact surface samples and cover zero-delta playback startup at both endpoints.

For a local preview, run `python -m http.server 8765 --bind 127.0.0.1 --directory public` from the Atlas root, then open `http://127.0.0.1:8765/tools/pseudosphere/index.html`. Opening the HTML directly as a local file does not support its ES modules.

Validation completed: 97 geometry/graph assertions and clipping checks; JavaScript syntax checks; independent checks of 200 geometry cases; browser checks for the Atlas entry, angle and triangle construction, limiting and ultraparallels, surface point placement and dragging, orbit/reset, cascade deletion/undo, persistence after reload, coordinate entry, and JSON export/import. Layout checks covered 390px, 1024px and 1440px viewports; the narrow toolbar overflow was corrected. No production deployment was performed.

References: [tractricoid](https://mathworld.wolfram.com/Pseudosphere.html), [Three.js OrbitControls](https://threejs.org/docs/pages/OrbitControls.html).
