# Cloud Pass ride feel: endless parallax, rider-locked fisheye, particles and sky

Slug: cloud-pass-ride-feel  
Type: feature  
Status: review  
Author: arananet  
Created: 2026-11-27  
Revised: 2026-11-28 (spec-writer, wo-gh-1: requirement and scenario ids, numeric bars, write set)  
Revised: 2026-11-28 (spec-writer, wo-gh-1 loopback 1: L1 to L4 from run 46116540211; R6, R8, R11, R13, R17 amended, R19 and R20 added)

## Purpose

Apply the three open-source techniques behind MengTo's Cloud Pass endless
three.js motorcycle ride to Punch Rider: (1) endless-riding parallax driven
by one cumulative travel station, (2) a wheel/pinch driven rider-locked
fisheye dolly zoom, (3) windborne particles under a shared-sun sky and
cloud layer. Source recipes: MengTo/Skills (MIT License),
agent-skills/3d/endless-riding-parallax, agent-skills/3d/scroll-fisheye-dolly-zoom
and agent-skills/3d/ride-particles-and-clouds. Credit: techniques adapted
from MengTo/Skills (MIT); the numeric checks in tests/cloud-pass-checks.mjs
are ports of that repo's examples/check.mjs files (MIT). Every ported
formula carries a code comment crediting MengTo/Skills (MIT).

### Reconciliation with active specs (checked 2026-11-27, re-checked 2026-11-28 against src/)

- moto-road-generation owns the road: seeded 60 m chunks (CHUNK_LENGTH 60),
  deterministic from (seed, chunkIndex), finite pool CHUNKS_AHEAD 5 /
  CHUNKS_BEHIND 2. That pool stays the recycling mechanism; no GPU-modulo
  instance recycling. The landscape transform applies only to the new vista
  group, never to the road, chunks, traffic or splat corridors.
- splat-landmarks and splat-world-platform own roadside alignment; splat
  corridors are never displaced by the vista loop.
- moto-punch-combat and absurd-physics-engine own camera feel: src/rider.js
  sets camera FOV toward 68 + 6 + fovKick (punch sets fovKick 8, decays 6/s),
  lerps FOV to 55 on wipeout, applies trauma shake and roll. The fisheye
  lens never writes the rider-owned camera state (see R9). Lens keys are
  keys not bound by combat (Q, E, A, D, arrows, P, Escape, Enter are bound).
- absurd-physics-engine requires 60 fps with 6 tumbling cars; R11 and R15
  hold the particle pool to that.
- The view is first person: the cockpit group (handlebars, arms) is a child
  of the camera in src/rider.js. The "rider subject" of the dolly zoom is
  therefore the cockpit anchor defined in R7, and the QA bar is that the
  cockpit does not grow or shrink while w changes. There are no chase or
  side views in this game; manual checks are written for the first-person view.
- Owner ruling, brain/decisions/0002-owner-ruling-wo-gh-1-design-standard.md
  (accepted 2026-11-28): this run is accepted without a design system or
  stated quality standard. The missing design/DESIGN.md and
  design/tokens.json are not a blocker for this order, and no file under
  design/ may be created. The ruling waives nothing else: the reviewer-ux
  compliance findings, reviewer-tests and reviewer-architecture findings
  are loopback scope L1 to L4, covered by R6, R8, R11, R13, R17, R19 and R20.
- src/main.js today keeps a second distance accumulator
  (`score += rider.speed * dt`) and src/rider.js keeps two (`this.distance`
  and `this.z`). R1 resolves both without changing scoring rules: the
  per-metre score term becomes the per-frame travel delta, numerically the
  same 1 point per metre.

### Scoping decision (operator, 2026-11-27)

Full Cloud Pass volumetric raymarched clouds are NOT ported: a raymarched
cloud pass needs a render-target pipeline that conflicts with the Spark.js
splat renderer compositing this scene and with the 60 fps criterion. In
scope instead: a layered sky and cloud layer in src/atmosphere.js sharing
one sun direction and time-of-day state with the particle highlights,
which keeps the technique's load-bearing rule (one shared sun and weather
state). Listed out of scope, not silently dropped.

## Terms

- travel: the single cumulative travel station, metres travelled by the
  rider since the run started, monotonic non-decreasing during play, 0 at
  start and after restart.
- w: lens width control, 0..1. w_target is the value input sets; w is the
  eased value the lens uses.
- saved pose: camera position, quaternion and fov as left by rider.update
  (or rider.updateWipeout) for the current frame, before the lens runs.
- cockpit anchor: camera-local point (0, -0.30, -0.55), the handlebar centre
  in src/rider.js, transformed by the saved pose.
- corridor: particle span of 34 units along z relative to the rider, from
  rider.z - 24 (ahead) to rider.z + 10 (behind).
- desktop / smaller device: smaller device when
  `matchMedia('(pointer: coarse)').matches` or
  `Math.min(screen.width, screen.height) < 768`; desktop otherwise
  (provisional rule, see Open items).

## Acceptance criteria

Criterion ids C1 to C15 are the run's acceptance criteria (the builder report
tables them). Requirement Rn is criterion Cn for n = 1..15; R16 to R18 are
delivery requirements without a criterion number. Every scenario id names
its requirement (S4.1 proves R4).

### R1 (C1) One cumulative travel station
While state is playing, the system shall advance exactly one travel value
by rider.speed * dt per frame, and rider.z, road.update, rider ground
contact (road.roadY / heightAt at rider.z), traffic, particles, the score
distance term and the game over distance readout (#go-distance) shall all
derive from it. rider.z shall equal -travel (start z is 0). No other
distance accumulator (a `+= speed * dt` or `-= speed * dt` that represents
rider distance) shall exist in src/main.js, src/rider.js, src/road.js or
src/atmosphere.js.

- S1.1: Given a fresh run, when 120 frames of dt 1/60 s at speed 38 m/s are
  simulated, then travel equals 76.0 m within 1e-9 and rider.z equals -76.0.
- S1.2: Given the same 120 frames, then the score gained from distance alone
  (no punches) equals 76 points within 1e-9, identical to the pre-change
  `score += rider.speed * dt` result.
- S1.3: Given the touched modules, when the source is searched for
  `speed * dt` with `+=` or `-=` applied to a distance, z or score
  variable, then the only hit is the single travel advance (code
  inspection, named in the builder report; car.z in src/traffic.js is a
  car position, not rider distance, and is not touched).
- S1.4: Given travel 500 m, when restart() runs, then travel is 0, rider.z
  is 0 and the next frame's distance score delta is 0.

### R2 (C2) Seeded road generation unchanged
The system shall generate chunk N for seed S with the same geometry, lanes
and roadside as before this change; src/road.js chunk generation code and
constants (CHUNK_LENGTH 60, CHUNKS_AHEAD 5, CHUNKS_BEHIND 2) are unchanged.

- S2.1: Given seed 12345 and chunkIndex 7, when the chunk is generated twice,
  then the position arrays of every chunk mesh are byte-identical
  (scripts/test.sh determinism section stays green and git diff of
  src/road.js shows no change inside the chunk generation function or
  those constants).

### R3 (C3) Vista parented to one landscape transform
The system shall place the distant vista (horizon mountain silhouettes and
a skyline silhouette) in src/atmosphere.js under one THREE.Group (the
landscape transform), and only that group shall receive the loop offset.
The vista sits between 300 m and 880 m from the rider (beyond the last
generated chunk at 5 x 60 m, inside the 900 m far plane) and follows the
rider's x and z each frame the way the existing sky does.

- S3.1: Given travel 0 and t 35 s (a quarter loop, offset x 1.2, z 12),
  when one frame updates, then every vista mesh's world position equals
  its rest position plus (rider follow + offset) and every road chunk,
  traffic car and splat corridor world position equals what it would be
  with the vista removed (unit check in tests or inspection: those objects
  are not children of the landscape group and no code writes the offset
  to them).
- S3.2: Given a w = 0 capture, then the vista silhouettes are visible at
  the horizon and not fully fogged out (capture cloud-pass-w0.png).

### R4 (C4) Finite vista loop, period 140 s, continuous join
The landscape transform offset shall be x = 1.2*(1-cos(a)), z = 12*sin(a),
a = 2*pi*(t % 140)/140, where t is game time in seconds (gameTime, which
stops during pause and hit-stop).

- S4.1: Given t = 139.99 and t = 140.01, then |x(139.99) - x(140.01)| and
  |z(139.99) - z(140.01)| are each below 0.02 units, and the central
  difference velocity on each side of the join (step 1e-3 s) differs by
  less than 1e-3 units/s on both axes (tests/cloud-pass-checks.mjs).
- S4.2: Given t = 0, 35, 70, 105, then the offset is (0, 0), (1.2, 12),
  (2.4, 0), (1.2, -12) within 1e-9.

### R5 (C5) Depth parallax ratio
With one focal length, a sideways camera displacement shall move a marker
at depth 10 units about ten times as far across the image as a marker at
depth 100 units.

- S5.1: Given a perspective projection with fov 74 degrees, aspect 16/9,
  and a 1 unit sideways camera move, then the ratio of screen-space
  displacement (10 unit marker / 100 unit marker) is between 9.9 and 10.1
  (tests/cloud-pass-checks.mjs).

### R6 (C6) Lens width input
When the player scrolls the mouse wheel over the canvas, pinches with
exactly two touches, or presses the lens keys, the system shall change
w_target clamped to 0..1, and w shall ease toward w_target as
w += (w_target - w) * (1 - exp(-dt / 0.15)) using real frame time (rawDt).
Default mappings (provisional, see Open items):
- wheel without modifier: w_target += deltaY * 0.001 (one 100 unit notch
  down = +0.1, wider); the event is preventDefault-ed (listener passive false);
- wheel with ctrlKey, metaKey, altKey or shiftKey: no w change and no
  preventDefault (browser keeps it);
- Minus or NumpadSubtract keydown: w_target += 0.1; Equal or NumpadAdd
  keydown: w_target -= 0.1;
- two-touch pinch: w_target += (d0 - d) / 400 where d0 is the finger
  distance at pinch start and d the current distance in CSS px (fingers
  together = wider). One-touch steering and tap punching are unchanged.
- Digit0 or Numpad0 keydown: w_target = 0 (lens reset; w then eases to 0
  with the same time constant, and below 1e-4 R9's direct render applies).
  Digit0 and Numpad0 are not bound by combat or menus.

- S6.1: Given w_target 0.95, when two unmodified wheel events of deltaY 100
  arrive, then w_target is 1.0 (clamped), and given w_target 0.05 and two
  Equal keydowns, then w_target is 0.0.
- S6.2: Given w 0 and w_target 1, when 0.45 s of frames elapse, then
  w >= 0.95; and with dt in steps of 1/30 s or 1/144 s the value of w after
  0.45 s differs by less than 0.01 (frame-rate independent).
- S6.3: Given a wheel event with ctrlKey true, then w_target is unchanged
  and event.defaultPrevented is false.
- S6.4: Given one touch dragging 90 px right, then touchSteer is 1 as today
  and w_target is unchanged.
- S6.5: Given state is menu, gameover or paused, then lens input is ignored
  (w_target unchanged).
- S6.6: Given state playing and w_target 0.7, when a Digit0 keydown arrives,
  then w_target is 0.0; the same for Numpad0; and after 1.5 s of frames from
  w 0.7 (0.7 * exp(-10), about 3.2e-5) w is below 1e-4 so the frame renders through renderer.render(scene, camera)
  directly (tests/cloud-pass-checks.mjs, on the Rider key handler with the
  existing stubs plus easeLens).

### R7 (C7) Rider-locked dolly zoom
Each frame the lens shall compute spread = 1 + 0.72*w, place the render
camera at anchor + (savedPosition - anchor) / spread (anchor = cockpit
anchor), and set the render camera fov so tan(fov/2) = spread * tan(savedFov/2),
so the cockpit's projected size is invariant. The cockpit is held at its
saved world pose for the lensed render (it is camera-parented, so the lens
compensates its local transform for that render and restores it after).

- S7.1: Given w in {0, 0.25, 0.5, 0.75, 1}, savedFov 74 and the 0.62 m
  handlebar at the anchor, then its projected width differs from the w = 0
  value by at most 1% (tests/cloud-pass-checks.mjs).
- S7.2: Given the same w values, then spread is 1, 1.18, 1.36, 1.54, 1.72
  within 1e-9 and the anchor's projected NDC position differs from w = 0 by
  at most 1e-6 (optical anchor check).
- S7.3: Given savedFov 82 (punch kick), when w = 1, then the render fov stays
  below 179 degrees and finite.

### R8 (C8) Barrel distortion in the final pass
While w > 0, the system shall render the scene to an overscanned render
target and draw it to the canvas through a full-screen distortion pass with
curve = 0.30*w*w, sampling at center + delta * (1 + curve*r2)/(1 + curve),
where center is the cockpit anchor's projected position saved for this
frame, delta = output uv - center and r2 = dot(delta, delta) in
aspect-corrected uv units. The overscan factor o shall be at least the
maximum per-axis sample extent over the four output corners, so no corner
samples outside the source.

The barrel formula shall have one source of truth: src/rider.js, the
module that owns barrelSample(), shall also export the final-pass fragment
shader source as LENS_PASS_FRAG, and src/main.js shall import that string
for its distortion pass instead of carrying its own shader text. The GLSL
sampling line in LENS_PASS_FRAG shall read exactly
`vec2 s = center + d * (1.0 + curve * r2) / (1.0 + curve);`, and no other
file in src/ shall contain the expression `(1.0 + curve * r2)`.

- S8.1: Given w in {0, 0.25, 0.5, 0.75, 1} and center at the anchor's
  projection, then curve is 0, 0.01875, 0.075, 0.16875, 0.30 within 1e-9,
  and all four output corners sample inside the overscanned source
  (tests/cloud-pass-checks.mjs corner coverage).
- S8.2: Given output uv equal to center, then the sample equals center
  (distortion anchored on the rider subject).
- S8.4: Given the final tree, then tests/cloud-pass-checks.mjs asserts that
  LENS_PASS_FRAG imported from src/rider.js contains the exact sampling
  line above once, that src/main.js imports LENS_PASS_FRAG and contains
  no `(1.0 + curve * r2)` of its own, and that barrelSample() for curve
  0.30, center (0.5, 0.42), aspect 16/9 and output uv (0.0, 0.0) equals
  the reference center + d * (1 + curve * r2) / (1 + curve), with d and r2
  as defined above, computed independently inside the test, within 1e-9. Changing the GLSL line to
  `(1.0 + 2.0 * curve * r2)` turns the suite red (mutation probe via
  CLOUD_PASS_SRC_DIR, named in the builder report).
- S8.3: Given w = 1, capture cloud-pass-fisheye.png shows road edges bending
  and no black or stretched corners (evidence, not a check).

### R9 (C9) w = 0 unchanged, no accumulated error
When w equals 0 (w < 1e-4 counts as 0), the system shall call
renderer.render(scene, camera) directly with no render target or post pass.
The lens shall never write the rider-owned camera's position, quaternion,
fov or cockpit transform as visible to the next rider.update; it builds the
render camera from the saved pose every frame.

- S9.1: Given w = 0, when a frame renders, then camera.position, quaternion
  and fov after the lens step are bit-identical to the values rider.update
  left (unit check or instrumented inspection), including during fovKick
  8, trauma shake and the wipeout lerp to 55.
- S9.2: Given 1000 frames of random wheel input followed by w easing back
  below 1e-4, then the saved pose of the next frame equals the pose a run
  with no lens input produces for the same rider state within 1e-9.
- S9.3: Capture cloud-pass-w0.png is visually the same framing as the
  baseline capture cloud-pass-baseline.png of the current game at the same
  seed and time (side by side in the builder report).

### R10 (C10) HUD undistorted
HUD and controls shall remain HTML elements outside the WebGL canvas,
composited after the distortion pass; no HUD element is drawn into the
WebGL frame.

- S10.1: Given w = 1, capture cloud-pass-fisheye.png shows the score,
  speed, hearts and pause/restart controls with straight, unbent text
  matching their w = 0 position and size.

### R11 (C11) Fixed instanced particle pool
src/atmosphere.js shall create one THREE.InstancedMesh of 920 instances on
desktop and 425 on a smaller device, once, never resized or reallocated
during play, with material depthTest true, depthWrite false, drawn in one
draw call.

- S11.1: Given the desktop rule, then the exported particle count is 920;
  given the smaller device rule, then 425 (tests/cloud-pass-checks.mjs on
  the exported pure function).
- S11.2: Given an Atmosphere constructed with the test's three stubs, then
  the material of its particle InstancedMesh (the mesh whose count is the
  pool size, using the particle vertex and fragment shaders) has
  depthTest === true and depthWrite === false (tests/cloud-pass-checks.mjs).
  The check reads those flags off that one material, not off a search of
  the whole of src/atmosphere.js, so the sky and cloud sheet materials
  cannot satisfy it. Separately, renderer.info.render.calls rises by exactly
  1 when the particle mesh is visible versus hidden (browser inspection
  named in the builder report).
- S11.3: Given a copy of src with only the particle material changed to
  depthWrite: true, or only to depthTest: false, when
  tests/cloud-pass-checks.mjs runs against it (CLOUD_PASS_SRC_DIR), then
  it exits non-zero; with the sky or a cloud sheet material changed to
  depthWrite: true instead, the S11.2 check is unaffected (mutation probes
  named in the builder report with the failing check name).

### R12 (C12) Corridor recycling
For particle i with seed depth seedZ_i, the system shall compute
u = mod(seedZ_i + travel + flutter_i(t), 34) with positive modulo
((a % 34) + 34) % 34, place it at z = rider.z + u - 24, at a height of
road.heightAt(x, z) plus its seeded height offset (sampled at the displaced
x, z), with alpha = wrapFade(u) * depthFade(cameraDepth), where
wrapFade is 0 at u = 0 and u = 34, 1 for u in [3, 31], linear between;
depthFade is 0 at camera depth <= 0.3 m, 1 from 1.5 m to 18 m, 0 at
>= 24 m, linear between.

- S12.1: Given seedZ + travel + flutter = -5, then u = 29 (positive modulo),
  and for 69 then u = 1 (tests/cloud-pass-checks.mjs).
- S12.2: Given u = 0 and u = 34 (and 1e-6 inside each), then alpha is 0
  within 1e-5; given u = 17 and camera depth 10 m, then alpha is 1
  (wrap visibility check).
- S12.3: Given camera depth 0.2 m or 30 m, then alpha is 0.

### R13 (C13) Wrap reseed and motion streaks
The sideways seed offset of particle i shall be a deterministic function of
(i, lap) where lap = floor((seedZ_i + travel + flutter_i)/34), using
src/rng.js hashInts, so it changes when the particle crosses the hidden
boundary. Each particle's streak is drawn from its previous frame world
position projected with the previous frame's view-projection matrix to its
current position projected with the current matrix. History resets
(previous = current, zero-length streak) on restart(), on wipeout start,
and when travel or rider.z jumps by more than 34 units in one frame
(camera cut or seek).

While `matchMedia('(prefers-reduced-motion: reduce)').matches` is true, every
particle streak shall have zero screen length (drawn at its current
position only); pool size, corridor placement, fades and the shared-sun
highlight are unchanged. The preference is read when Atmosphere is
constructed and re-read on the media query's change event, so toggling the
OS setting mid-run takes effect on the next frame without a reload. The
streak length rule is reachable from node through an export of
src/atmosphere.js (a pure function or a constructor option) so S13.3 runs
without a browser.

- S13.1: Given 920 particles crossing from lap k to k+1, then at least 99%
  get a different sideways offset, and the same (i, lap) always yields the
  same offset (tests/cloud-pass-checks.mjs).
- S13.2: Given restart() or a 100 unit travel jump, then on the next frame
  every streak has zero screen length.
- S13.3: Given reduced motion true and a particle whose projected position
  moves 0.05 NDC units between two frames, then its streak screen length is
  0; given reduced motion false and the same motion, then it is 0.05 within
  1e-9; and when the media query change event flips the preference to
  true, the next frame's streaks are zero length (tests/cloud-pass-checks.mjs).

### R14 (C14) Shared sun and weather state
src/atmosphere.js shall own one sun state object (unit sun direction, sun
colour, timeOfDay, cloud density) that the sky and cloud layer uniforms,
the particle highlight uniforms and the existing scene DirectionalLight in
src/main.js all read by reference, not by copy. The cloud layer shall be at
least two layered, depth-tested cloud sheets lit from that sun, with
per-layer transmittance exp(-density * stepLength). The default time of
day reproduces the current palette (sun colour 0xff9a5c, light offset
(-60, 35, 80) from the rider); a `sunset` preset lowers sun elevation and
warms the colour. atmosphere exports setTimeOfDay(name) for 'default' and
'sunset'; the page reads `?tod=sunset` once at boot for evidence captures
(provisional, see Open items).

- S14.1: Given setTimeOfDay('sunset'), then on the next frame the sky
  uniform, the particle uniform and the DirectionalLight direction equal
  the same sun direction within 1e-9.
- S14.2: Given density 0.8 and stepLength 0.5 over 4 steps, then the
  product of per-step transmittance equals exp(-0.8 * 2.0) within 1e-9
  (tests/cloud-pass-checks.mjs transmittance consistency).
- S14.3: Capture cloud-pass-sunset.png shows sky, clouds and particle
  highlights in the sunset palette together; a splat landmark occludes the
  sky behind it (manual check).

### R15 (C15) Performance floor
With the full particle pool active and 6 punched cars tumbling, on desktop
at 1280 x 720 the mean frame time over 10 s shall be at most 16.7 ms and
the 95th percentile at most 20 ms, at w = 0 and at w = 1.

- S15.1: Given a desktop browser run with 920 particles, 6 tumbling cars and
  an in-page performance.now() frame sampler, then the measured mean and
  p95 for w = 0 and w = 1 are recorded in the builder report with the
  machine named (manual measurement; NOT RUN must be stated if no GPU
  browser is available).

### R16 Test wiring
tests/cloud-pass-checks.mjs (plain node, no dependencies, MIT credit header
for MengTo/Skills) shall implement S4.1, S4.2, S5.1, S6.6, S7.1, S7.2, S8.1,
S8.2, S8.4, S11.1, S11.2 (material flags part), S12.1, S12.2, S12.3, S13.1,
S13.3, S14.2, S17.1, S19.1, S19.2 and S20.1, print one line per check
and a total count, and exit non-zero on any failure. scripts/test.sh shall
run it, and its em dash scan list shall include
.openspec/specs/cloud-pass-ride-feel.spec.yaml,
.openspec/specs/cloud-pass-ride-feel/spec.md and tests.

- S16.1: Given the final tree, when `sh scripts/test.sh` runs, then it prints
  the cloud-pass check count, ends with ALL CHECKS PASSED and exits 0, and
  `node --check` passes for src/main.js, src/road.js, src/rider.js and
  src/atmosphere.js.
- S16.2: Given one check is broken on purpose (for example the vista period
  set to 139), then tests/cloud-pass-checks.mjs exits non-zero.

### R17 README attribution
README.md shall contain the line `Made with ANVIL, an open source software
factory.` linked to https://anvil.arananet.net, and a credit naming
MengTo/Skills (MIT License) for the ported techniques and checks.

README.md shall also state the lens direction and reset explicitly, with
the sentence `Minus or wheel down widens the fisheye, Equal/plus or wheel up
narrows it.`, the mobile line `pinch two fingers together to widen the
fisheye and apart to narrow it`, and `0 resets the lens`. The old wording
`widen or narrow the fisheye lens` (which does not say which input does
which) is removed.

- S17.1: Given README.md, then
  `[Made with ANVIL, an open source software factory.](https://anvil.arananet.net)`,
  `MengTo/Skills` with `MIT`, `Minus or wheel down widens the fisheye, Equal/plus or wheel up narrows it.`,
  `pinch two fingers together to widen the fisheye and apart to narrow it`
  and `0 resets the lens` all appear, and `widen or narrow the fisheye lens`
  does not (grep in tests/cloud-pass-checks.mjs).

### R18 Guardrails
No new npm dependency, no build step, no em dash (U+2014) or en dash
(U+2013) in any file this order writes.

- S18.1: Given the final diff, then package.json dependencies are unchanged,
  no bundler config is added, and grep for U+2014 and U+2013 over the
  write set returns nothing.

### R19 In-game lens copy
index.html shall teach the lens control in the game itself, using the same
direction words as README.md:
- #hint text, exactly: `A/D or arrows to steer &middot; Q/E or click
  left/right half to punch &middot; Minus/wheel down widens fisheye,
  Equal/wheel up narrows, 0 resets &middot; P pause` (one line of source;
  shown here wrapped).
- start card .keys copy: the Desktop line gains the sentence `Minus or
  wheel down widens the fisheye, Equal/plus or wheel up narrows it, 0
  resets it.` and the Mobile line gains `pinch two fingers together to
  widen the fisheye and apart to narrow it.`; the existing steer, punch,
  hits and near miss copy is kept word for word.
- #hint stays at 12 px, keeps pointer-events none, and is fully inside the
  viewport from 360 px to 1920 px wide: it may wrap to at most 3 lines
  (white-space normal and a max-width of calc(100vw - 24px)) and never
  causes horizontal page scroll. The start card is unchanged in size rules
  (max-width 440 px) and stays fully visible at 360 x 640 without scrolling
  the card content off screen.

- S19.1: Given index.html, then #hint contains `Minus/wheel down widens
  fisheye`, `Equal/wheel up narrows` and `0 resets`, and the .keys
  paragraph contains `Minus or wheel down widens the fisheye, Equal/plus or
  wheel up narrows it, 0 resets it.` and `pinch two fingers together to
  widen the fisheye and apart to narrow it.` (grep in tests/cloud-pass-checks.mjs).
- S19.2: Given index.html, then the existing copy `A/D or arrows to steer`,
  `Q/E or click left/right half to punch`, `P pause`,
  `3 hits and you wipe out. Near misses pay +50.` is still present (grep).
- S19.3: Given a 360 x 640 viewport, capture cloud-pass-hint-360.png shows
  the whole #hint text readable inside the viewport and
  document.documentElement.scrollWidth equals 360 (evidence plus the
  measured value in the builder report); capture cloud-pass-start-360.png
  shows the start card with the new keys copy and the Ride button visible.

### R20 Decision record for the lens and the shared sun
brain/decisions/0001-cloud-pass-lens-and-shared-sun.md shall record, each
with context, decision and consequence (the trade-off it makes harder):
(a) the NDC projection shift in lensPose that pins the below-axis cockpit
anchor; (b) the separate lens camera rebuilt from the saved pose, the
overscanned half-float 4x MSAA render target capped at 4096 px and the
final pass doing tone mapping and colour space conversion, at the cost of
a second scene render while w > 0; (c) sunState as one module-level
mutable object shared by reference by sky, clouds, particles, the
DirectionalLight and fog, including that a second Atmosphere or a later
test in the same process sees mutated state unless it calls
setTimeOfDay('default'); (d) the sky dome moving from src/main.js into
src/atmosphere.js; (e) LENS_PASS_FRAG living in src/rider.js beside
barrelSample() as the one source of the barrel formula (R8). The record
names wo-gh-1 and status accepted, and cites decision 0002 only for its
numbering.

- S20.1: Given the final tree, then
  brain/decisions/0001-cloud-pass-lens-and-shared-sun.md exists and
  contains the headings or labels Context, Decision and Consequences and
  the terms lensPose, LENS_PASS_FRAG, sunState and setTimeOfDay
  (grep in tests/cloud-pass-checks.mjs).

## Evidence the run must produce

Captures (evidence, never a check), same seed and comparable moment,
compared side by side in the builder report: cloud-pass-baseline.png
(current game before the change), cloud-pass-w0.png, cloud-pass-fisheye.png
(w = 1), cloud-pass-sunset.png; plus cloud-pass-hint-360.png and
cloud-pass-start-360.png for R19. Plus: the test count from the suite run,
the S1.3 and S11.2 inspection notes, the S8.4 and S11.3 mutation probe
results, the S19.3 scrollWidth value, and the R15 measurement or NOT RUN.

## Out of scope

- Full volumetric raymarched clouds (layered sky and cloud sheets instead).
- Replacing seeded chunk generation with GPU-modulo instance recycling.
- Any change to punch combat, traffic behaviour, scoring rules or the absurd
  physics engine (R1 rewires the distance score term to travel with
  identical values; that is not a scoring change).
- A new on-screen HUD odometer element (see Open items); a player-facing
  time-of-day control; weather gameplay effects (rain physics, wet road).
- Any file under design/ (design/DESIGN.md, design/tokens.json): decision
  0002 authorises none.
- A persistent on-screen lens readout: L4 allowed a readout or a documented
  reset; this spec takes the documented reset (Digit0/Numpad0, R6) plus the
  in-game copy (R19).
- Lowering the lens ceiling under prefers-reduced-motion (the fisheye only
  engages on player input; R13 covers the always-on streaks).
- Deploying, merging or publishing anything; the run stops at the human gate.

## Allowed write set

- src/atmosphere.js (new)
- src/main.js (travel wiring, lens render path, atmosphere hookup, sun light reads shared state, `?tod` read)
- src/rider.js (travel station, lens input listeners; FOV, shake and wipeout code unchanged)
- src/road.js (only if a travel read is needed outside chunk generation; R2 code untouched)
- index.html (R19: #hint text and its CSS rule, start card .keys copy; also a HUD wrapper or canvas listener attribute if needed; HUD stays HTML)
- brain/decisions/0001-cloud-pass-lens-and-shared-sun.md (new, R20)
- tests/cloud-pass-checks.mjs (new)
- scripts/test.sh (run the checks, extend the em dash scan list)
- README.md (R17)
- .openspec/specs/cloud-pass-ride-feel/spec.md and .openspec/specs/cloud-pass-ride-feel.spec.yaml (kept in sync)
- run artifacts under runs/wo-gh-1/ (captures, reports)

Must not change: anvil.json (protected), src/physics.js, src/traffic.js,
src/splats.js, src/rng.js, public/, package.json dependencies, other specs,
anything under design/, brain/decisions/0002-owner-ruling-wo-gh-1-design-standard.md.

## Open items for the owner

1. Input mappings and easing constants in R6 (wheel 0.001 per deltaY unit,
   keys +/-0.1, pinch /400 px, time constant 0.15 s, direction: wider on
   wheel down, Minus and pinch-in) were not stated by the order; they are
   provisional defaults.
2. "Smaller devices" was not defined; the coarse-pointer or < 768 px rule
   in Terms is provisional.
3. There is no time-of-day system today; R14's 'default' and 'sunset'
   presets and the `?tod=sunset` boot parameter are the minimum needed to
   produce the sunset capture. Confirm or name another switch.
4. The order lists a "HUD odometer" as a travel reader but the HUD has none
   (only #go-distance on game over). This spec wires #go-distance and adds
   no new HUD element; say if an on-screen odometer is wanted.
5. Particle fade widths (3 units at wrap ends; depth 0.3/1.5/18/24 m) and
   the vista distance band (300 to 880 m) are provisional numbers chosen to
   fit the corridor, fog (80 to 420 m) and far plane (900 m).
6. R15 tightens "frame rate holds" to mean <= 16.7 ms, p95 <= 20 ms at
   1280 x 720; the reference desktop machine is not named by the order.
7. The scene DirectionalLight reading the shared sun (R14) is included so
   sky, light and particles cannot disagree; confirm.
8. Loopback 1: the lens reset key (Digit0/Numpad0, R6) and the exact hint
   and start card copy (R19) are spec-writer choices; L4 named the
   direction sentence but not the reset key or the hint wording. On touch
   devices the only way back to w = 0 is pinching apart (up to 400 px of
   finger travel for a full sweep); say if a touch reset (for example a
   double tap with two fingers) or a restart that also resets the lens is
   wanted.
9. Loopback 1: the #hint wrap rule (at most 3 lines at 360 px) and the
   360 x 640 start card bar in R19 are provisional floors chosen because
   the existing #hint is white-space nowrap and the longer copy would
   otherwise overflow small phones.
