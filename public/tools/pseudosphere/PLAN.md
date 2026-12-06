# Pseudosphere construction studio

## Atlas integration

Add a card to the existing collection and an applet at `./tools/pseudosphere/index.html`, with a return link to the Atlas. Keep the current static deployment and use local assets, including a pinned, licensed copy or bundle of Three.js and OrbitControls. Use the existing local HTTP preview workflow for modules. The first visit opens a small, editable geodesic triangle with distinguishable vertex labels and angle/area readings. New starts a blank construction and Undo restores the previous one.

## One construction in two views

Place an orthographic 3D surface and a conformal Poincaré upper half-plane map side by side. On small screens stack them or offer an accessible view switch. Both views share one construction graph, selection, vertex names, colors, and staged tool inputs. Give each view a clear heading, keep the current tool prompt visible, and provide keyboard-accessible controls and an object list. Use restrained surface shading, meridians, parallels of latitude, and a distinct rim. Distinguish the reference grid from constructed geodesics.

Store points as lifted coordinates `(x,y)`, with real unwrapped x and y > 0. For the unit tractricoid, map the smooth region y > 1 into 3D using

```
F(x,y) = (cos(x)/y, sin(x)/y, acosh(y) − sqrt(y² − 1)/y)
```

The coordinate derivatives are orthogonal with squared norms 1/y². Intrinsic computations therefore use the half-plane metric ds² = (dx² + dy²)/y² and curvature −1. The circle y = 1 is the limiting rim. Shade the map region below it, where constructions continue intrinsically. Choose and label a finite display cutoff, for example y = 12. Geodesics continue intrinsically above the cutoff too. Keep map units isotropic on resize. Provide map pan/zoom and surface orbit/zoom/reset.

Coordinates separated by 2π in x map to the same point on the surface. Keep their lifted identities separate. Give the surface a reference meridian shared with the map. A surface pick selects the lift nearest the last construction input, current drag position, or map center in that order. Show the selected unwrapped x or turn in the inspector. Use the map or object list to select overlapping lifts. Distance and angle calculations refer to the displayed lifts. An intrinsic geodesic may wind around the horn.

Use orthographic orbit controls with a click/drag threshold. Raycast the nearest visible mesh hit, derive its azimuth and radius, then recover the lifted x and y. Match scene up-axis transformations when computing the inverse. Surface point drags should suspend orbit; an empty-space drag or dedicated orbit action rotates the camera. Back-facing objects must respect depth on solid surfaces. Keep the map usable and explain the 3D status if WebGL initialization fails.

## Construction tools

| Tool | Inputs and result |
| --- | --- |
| Select, point, point on object | Select in either panel, drag free points, slide constrained points along the host. |
| Line, ray, segment | Choose two distinct points. A ray starts at the first and runs through the second. |
| Distance, midpoint | Pick two points. Inspect intrinsic distance or construct the equidistant point on the geodesic. |
| Circle | Choose its center, then a point on the circumference. Report the hyperbolic radius. |
| Angle | Select A, B, C. Mark the angle at B between the two geodesic tangents and report degrees. |
| Triangle | Select three vertices. Draw the three geodesic sides and show side lengths, interior angles, angle sum, perimeter, and area from angle defect in radians. |
| Polygon | Select successive vertices and finish explicitly. Use geodesic edges and validate any reported area for simple, nondegenerate shapes. |
| Perpendicular | Select a geodesic then choose a point. Construct the perpendicular through the point, including a point on the line. |
| Limiting parallels | Select a line then an off-line point. Create one geodesic for each ideal endpoint, including infinity for a vertical source. Commit both results as one action. |
| Ultraparallel | Select a line then an off-line point. Choose the unique ultraparallel whose common perpendicular passes through that point. Show or identify the perpendicular foot. |

Use existing Curvature conventions where applicable. Users can select an existing input or place a point during construction. Show the next input and provide Escape/Cancel. Reject repeated or collinear inputs where a construction requires positive area. Keep dependent constructions present but marked undefined when dragging makes their inputs degenerate, and recover immediately when validity returns.

Curvature also offers tangent groups, transforms and analytic/traced loci. These are extensions beyond the core tools above. If full tool parity is required, reuse Curvature’s existing analytic solvers via the half-plane/disk Cayley isometry, retaining source links and branch handling. Describe the actual tool coverage at handoff.

## Geometry and rendering

Derive all geometry from the graph of persistent IDs. Use one pure geometry layer for both renderers. Geodesics are vertical lines or circles orthogonal to y = 0. Compute d(A,B) = 2 asinh(hypot(Δx,Δy)/(2√(yA yB))). Normalize tangent vectors at the vertex for angle calculations, taking account of the direction to the two endpoints. A circle of intrinsic radius r around (a,b) has Euclidean center (a,b cosh r) and radius b sinh r. Reuse Curvature’s centered-disk construction for the perpendicular and ultraparallel if convenient.

Sample or parameterize the same lifted curves for both renderers. Clip at crossings of y = 1 and the display cutoff, splitting each visible component. An arc can exit above the cutoff and reenter. Take enough samples to resolve both intrinsic shape and wrapped 3D azimuth. Avoid long chords across winding paths and gaps. Segment or triangulate any 3D fill on the surface. Drawing just the geodesic outline in 3D and filling the intrinsic map is sufficient. Render depth-tested construction strokes just above the mesh to avoid z-fighting.

## Editing and persistence

One completed construction, drag, cascade deletion, or reset takes one undo step. Incomplete construction cancellation discards any provisional points. Keep independent points when deleting a shape. Expose a visible Delete action and an object list, including clipped and temporarily undefined objects. Keep stable IDs and counters across undo, redo, and loading. Save/restore under an applet-specific versioned browser key. Include portable JSON download/load with validation before replacing the current graph. Reject dangling references, cycles, invalid coordinates, and unknown object types; preserve the user’s work on failed import.

## Acceptance checks

1. Verify the surface embedding, period, metric, inverse-pick mapping and rim/cutoff classifications. Compare vertical distance against |log(y₂/y₁)|. Check midpoint equality, circle radii, triangle area defect, right-angle tangent pairs and endpoint membership for both limiting parallels.
2. Verify ultraparallel ideal endpoints are disjoint and the common perpendicular meets both lines at 90°. Include a vertical source, off-axis cases, a moved point on the source, then recovery.
3. Test a curve crossing the cutoff twice, a curve partly below the rim, points on different lifts with the same 3D image, and a drag across the azimuth seam. Confirm clipped curves have separate visible components.
4. Open the catalog entry over local HTTP and operate both panels in a browser. Create points, angle, triangle and parallels, pick or drag in 3D, orbit/zoom/reset, then cascade-delete and undo. Round-trip a saved construction, including dependencies. Inspect a narrow viewport and check browser errors and external requests. Record which checks actually ran.

References for the implementation are the [tractricoid parameterization](https://mathworld.wolfram.com/Pseudosphere.html) and [Three.js OrbitControls](https://threejs.org/docs/pages/OrbitControls.html).
