# Decision 0001: Cloud Pass lens and shared sun

Status: accepted

Date: 2026-11-28
Work order: wo-gh-1 (spec cloud-pass-ride-feel, R8, R9, R10, R12, R20)
Numbering: 0001 was reserved for this record; the owner ruling of the same order took 0002 (see decision 0002) for that reason only.

Techniques ported from MengTo/Skills (MIT License): scroll-fisheye-dolly-zoom and ride-particles-and-clouds.

## Context

wo-gh-1 adds a rider-locked fisheye dolly zoom and a sky, cloud and particle layer that share one sun. The rider module owns the camera pose and FOV for combat feel (fovKick, hit-stop shake, wipeout tumble), and that behaviour must be unchanged at w = 0. The Spark.js splats are composited into the same scene, and the game must hold 60 fps. Review of run 46116540211 found the barrel formula duplicated between a JS function and a GLSL string, and asked for these choices to be recorded.

## Decision

(a) lensPose projection shift. lensPose(saved, w) dollies the camera toward the cockpit anchor by 1/spread and multiplies tan(fov/2) by spread (spread = 1 + 0.72 * w). The anchor sits below the optical axis, so the dolly alone would slide it up the screen; lensPose returns an NDC shift in y that pins the anchor to its w = 0 screen point. Only y is needed because the anchor has x = 0.

(b) Separate lens camera and render target. Every frame the lens camera is rebuilt from the rider's saved pose, so input never accumulates camera error and the rider camera itself is never touched. While w > 0 the scene renders into an overscanned half-float render target with 4x MSAA, each side capped at 4096 px, and the final pass does tone mapping and colour space conversion. Below LENS_EPSILON the original camera renders directly.

(c) sunState. One module-level mutable object in src/atmosphere.js holds the sun direction, colour, cloud density, sky colours and fog colour. The sky, cloud sheets, particle highlights, the scene DirectionalLight and the fog hold these very objects by reference; setTimeOfDay(name) mutates them in place.

(d) Sky dome location. The sky dome moved from src/main.js into src/atmosphere.js, beside the clouds and particles that read the same sun.

(e) One barrel source. src/rider.js owns barrelSample() (CPU form, used for overscan) and exports LENS_PASS_FRAG (GPU form, the final-pass fragment shader). src/main.js imports LENS_PASS_FRAG and carries no shader text of its own for the barrel. tests/cloud-pass-checks.mjs checks both against one reference and a mutation probe of the GLSL line.

## Consequences

- (a) The lens math depends on COCKPIT_ANCHOR having x = 0. Moving the anchor sideways needs an x shift too, and the distortion centre must follow it.
- (b) While w > 0 the scene is rendered a second way (into the target, then the final pass), which costs GPU time and memory that w = 0 does not pay. Anything that reads the render target size (the particle viewport) must use the target, not the drawing buffer.
- (c) Shared mutable state is easy to break: a second Atmosphere, or a later test in the same process, sees whatever the last setTimeOfDay call left unless it calls setTimeOfDay('default') first. Adding a reader means holding the same object, not a copy.
- (d) src/main.js no longer owns sky colours; scene changes to the sky go through src/atmosphere.js.
- (e) The GLSL lives in a JS module that also holds gameplay code, so the shader is edited in src/rider.js, not beside the quad in src/main.js. In exchange the formula cannot drift between CPU and GPU without the suite going red.
