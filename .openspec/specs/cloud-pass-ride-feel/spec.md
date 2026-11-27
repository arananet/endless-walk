# Cloud Pass ride feel: endless parallax, rider-locked fisheye, particles and sky

Slug: cloud-pass-ride-feel  
Type: feature  
Status: review  
Author: arananet  
Created: 2026-11-27

## Description

Applies the three open-source techniques behind MengTo's Cloud Pass
endless three.js motorcycle ride to Punch Rider: (1) endless-riding
parallax driven by one cumulative travel station, (2) a scroll-driven
rider-locked fisheye dolly zoom, and (3) windborne particles under a
shared-sun sky layer. Source recipes: MengTo/Skills (MIT License),
agent-skills/3d/endless-riding-parallax,
agent-skills/3d/scroll-fisheye-dolly-zoom and
agent-skills/3d/ride-particles-and-clouds. Credit: techniques adapted
from MengTo/Skills (MIT); the numeric checks in the test plan are ports
of that repo's examples/check.mjs files (MIT).

Reconciliation with active specs on the same surfaces (checked
2026-11-27 before filing):
- moto-road-generation owns the road: seeded 60 m chunks, deterministic
  from (seed, chunkIndex), generated ahead and disposed behind. This
  spec does NOT replace chunk generation with GPU-modulo instance
  recycling; the existing finite chunk pool (CHUNKS_AHEAD 5,
  CHUNKS_BEHIND 2) is the recycling mechanism, and the parallax
  landscape transform applies only to a new distant vista group, never
  to the road, chunks, traffic or splat corridors.
- splat-landmarks and splat-world-platform own roadside alignment:
  splat corridors are never displaced by the vista loop, so landmark
  alignment criteria in those specs still hold.
- moto-punch-combat and absurd-physics-engine own the camera feel in
  combat: the rider already drives FOV (base 68 + 6 + fovKick, punch
  kick +8, wipeout lerp to 55) plus hit-stop shake. The fisheye lens is
  a post pass layered on the rider's per-frame pose; at width 0 the
  original lens renders directly and every existing FOV behaviour is
  unchanged. Lens keyboard input uses keys not bound by the combat
  spec (plus/minus), and modified wheel gestures stay with the browser.
- absurd-physics-engine requires 60 fps with 6 tumbling cars: the
  particle pool is one fixed instanced draw with the caps below.

Scoping decision (explicit, operator, 2026-11-27): the Cloud Pass
volumetric cloud raymarching is NOT ported in full. A full raymarched
cloud pass needs a render-target pipeline that conflicts with the
Spark.js splat renderer already compositing this scene and with the
60 fps criterion above. In scope instead: a layered sky and cloud
layer in the new atmosphere module that shares sun direction and
time-of-day state with the particle highlights, which preserves the
source technique's load-bearing rule (one shared sun and weather
state for sky and particles). Full volumetric raymarching is listed
out of scope, not silently dropped.

## Acceptance criteria

1. **C1.** Given the game is playing, when any system needs travel distance (road chunk recycling, rider ground contact, traffic, particles, HUD odometer and distance score), then it reads the single cumulative travel station and no second distance accumulator exists in the touched modules
2. **C2.** Given seed S and chunkIndex N, when chunk N is generated twice after this change, then the road geometry, lanes and roadside are identical, exactly as moto-road-generation already requires (the parallax work does not change seeded generation)
3. **C3.** Given the distant vista (horizon mountains and skyline silhouette in the atmosphere module), when it is displaced for parallax, then the whole vista is parented to one landscape transform and the road, chunks, traffic and splat corridors are not displaced by it
4. **C4.** Given the finite vista loop with period 140 s, when elapsed time crosses the loop join, then the vista offset follows x = 1.2*(1-cos(a)) and z = 12*sin(a) with a = 2pi*(t % 140)/140, and position and velocity are continuous across the join (checked numerically at 139.99 s and 140.01 s)
5. **C5.** Given the same focal length, when a sideways displacement is applied, then a marker at 10 units moves about ten times as far across the image as a marker at 100 units (numeric check, tolerance per tests/cloud-pass-checks.mjs)
6. **C6.** Given the rider is riding, when the player uses mouse wheel, pinch, or the plus/minus keys, then the lens width control w moves toward its target clamped to 0..1 and eased over elapsed time, and a wheel gesture with a modifier key is left to the browser
7. **C7.** Given lens width w, when the fisheye dolly zoom is applied, then spread = 1 + 0.72*w, the subject-to-camera vector is divided by spread and tan(fov/2) is multiplied by spread, so the rider subject's visible size stays invariant within a few percent between w = 0 and w = 1
8. **C8.** Given lens width w, when the final scene pass samples the image, then curve = 0.30*w*w and the sample position is center + delta * (1 + curve*r2)/(1 + curve), with the distortion centered on the rider subject's saved projected position and overscan covering the corners
9. **C9.** Given w = 0, when a frame renders, then the original lens renders directly with the rider's existing FOV behaviour unchanged (base FOV plus fovKick, hit-stop shake, wipeout tumble), and because the lens rebuilds from the saved pose each frame, repeated wheel input never accumulates camera error
10. **C10.** Given the fisheye pass runs, when the frame is presented, then HTML HUD and controls are drawn after the distortion pass and appear undistorted
11. **C11.** Given the atmosphere module runs, when particles are created, then they are one fixed instanced pool of 920 instances on desktop and 425 on smaller devices, rendered with depth testing on and depth writes off, in a single instanced draw
12. **C12.** Given a particle with seed depth seedZ, when travel advances, then its corridor position is z = mod(seedZ + travel + flutter, 34) - 24 using positive modulo over the 34 unit corridor, its height samples the road terrain height at its displaced position, and it fades at both wrap ends and again in camera depth (near and far)
13. **C13.** Given a particle crosses the hidden wrap boundary, when it re-enters, then its sideways seed offset changes at that boundary, and its motion streak is drawn from its previous and current positions projected through their respective camera matrices, with that history reset after a camera cut, seek or wipeout restart
14. **C14.** Given the sky and cloud layer and the particles render in the same frame, when the time of day changes (for example to sunset), then both read the same sun direction and weather state, so cloud light and particle highlights change together (scoped cloud layer per the description; full volumetric raymarching is out of scope)
15. **C15.** Given 60 fps on desktop, when the full particle pool is active and 6 punched cars are tumbling, then the frame rate holds, preserving the absurd-physics-engine performance criterion

## Test plan

- Automated: node tests/cloud-pass-checks.mjs ports the three MengTo check.mjs numeric checks (MIT): vista loop velocity continuity across the 140 s join and the 10 vs 100 unit depth ratio; fisheye subject-scale invariance, optical anchor and corner coverage for w in 0, 0.25, 0.5, 0.75, 1; particle wrap visibility (invisible at both corridor ends, visible mid-corridor) and cloud transmittance exp(-density*stepLength) consistency
- Automated: sh scripts/test.sh green, including node --check on every touched module (src/main.js, src/road.js, src/rider.js and the new src/atmosphere.js) and the new spec added to the em dash scan list in scripts/test.sh
- Manual: ride in chase and side views and confirm a nearby tree visibly crosses a distant vista roofline faster than the vista moves; confirm wheels stay on the ground while the vista is displaced
- Manual: scroll from w = 0 to w = 1 and back; confirm the rider cockpit size is unchanged, road edges bend at full width, and scrolling back recovers the first frame exactly
- Manual: pause travel and orbit attention across one particle: confirm it passes in front of or behind the rider by depth and that a splat landmark occludes sky behind it; switch to sunset and confirm particle highlights and sky change together
- Evidence for the human gate: rendered captures of the current game and of the changed game at w = 0, at full fisheye, and at sunset, compared side by side in the builder report

## QA notes

The fisheye is a feel feature: if the cockpit grows or shrinks while
scrolling, the dolly zoom math is wrong even if the edges bend. The
vista loop must be invisible as a loop; any visible jump at 140 s is
a failure, not a quirk.

## Out of scope

- Full volumetric raymarched clouds (scoped out per the description; layered sky and cloud layer sharing sun state instead)
- Replacing seeded chunk generation with GPU-modulo instance recycling
- Any change to punch combat, traffic behaviour, scoring or the absurd physics engine
- Weather gameplay effects (rain physics, wet road handling); particles and sky are visual only
- Deploying or merging anything (the ANVIL run stops at the human gate)

---

Folder-format copy filed by the operator at ANVIL filing (wo-gh-1) so the factory line reads the spec at .openspec/specs/cloud-pass-ride-feel/spec.md, mirroring the proven consumer projects (doom-fire, ascii-aurora). The project-convention flat file .openspec/specs/cloud-pass-ride-feel.spec.yaml carries the same content and remains the project's spec of record.

