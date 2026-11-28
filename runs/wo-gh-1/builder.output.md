# Builder report: wo-gh-1, cloud-pass-ride-feel

Spec: .openspec/specs/cloud-pass-ride-feel/spec.md (the project-convention flat file .openspec/specs/cloud-pass-ride-feel.spec.yaml carries the same content; neither spec file was edited by this station). Slug: cloud-pass-ride-feel. Tests: tests/cloud-pass-checks.mjs (from the test-writer, not edited). Techniques and checks adapted from MengTo/Skills (MIT License); every ported formula carries a code comment crediting MengTo/Skills (MIT).

## Result

- `sh scripts/test.sh`: exit 0, ends with `ALL CHECKS PASSED`, cloud-pass line `cloud-pass checks: 37 total, 36 passed, 0 failed, 1 skipped` (the skip is S2.1 base-ref compare, which only runs when `ANVIL_WORK_ORDER_ID=wo-gh-1`).
- `ANVIL_WORK_ORDER_ID=wo-gh-1 sh scripts/test.sh`: exit 0, `cloud-pass checks: 37 total, 37 passed, 0 failed, 0 skipped`, `ALL CHECKS PASSED`.
- `node --check src/main.js`, `node --check src/road.js`, `node --check src/rider.js`, `node --check src/atmosphere.js`: all ok.
- Exact test count from the suite run: 37 checks (36 passed + 1 skipped without the order id; 37 passed with it).
- No test was edited, skipped or deleted.

## What changed (file, scenario served)

- **src/rider.js** (C1, C6 to C9)
  - Single travel station: `this.travel` with one advance `this.travel += this.speed * dt`. `z` is now a getter returning `-this.travel`. `this.distance` and `this.z -= ...` are removed. `reset()` zeroes travel. (S1.1, S1.3, S1.4)
  - Pure lens functions: `COCKPIT_ANCHOR` (0, -0.30, -0.55), `lensSpread` (1 + 0.72 * w), `lensCurve` (0.30 * w * w), `easeLens` (tau 0.15 s), `lensPose`, `anchorNdc`, `barrelSample`, `lensOverscan`.
    - `lensPose` divides the anchor-to-camera vector by spread and multiplies tan(fov/2) by spread.
    - It also returns an NDC `shift` that pins the anchor to its w = 0 screen point. This is the spec gap S7.2 the test-writer flagged: the anchor sits below the optical axis.
    - At w < 1e-4 it returns the saved pose unchanged. It never mutates its input.
  - Lens input (S6.1 to S6.5, plus the R6 pinch check):
    - Unmodified canvas wheel, registered with `{ passive: false }`, gives w_target += deltaY * 0.001 and calls preventDefault. A wheel with ctrl, meta, alt or shift is left alone.
    - Minus and NumpadSubtract give +0.1; Equal and NumpadAdd give -0.1. Lens keys repeat while held; combat keys are unchanged.
    - Two-touch pinch gives w_target = base + (d0 - d) / 400. A pinch never steers and never ends as a tap punch.
    - All lens input is gated by `lensEnabled`.
  - FOV, fovKick, trauma shake, roll and wipeout code are unchanged.
- **src/atmosphere.js** (new; C3, C4, C11 to C14)
  - Vista: `VISTA_PERIOD = 140` and `vistaOffset(t)`, giving x = 1.2 * (1 - cos a) and z = 12 * sin a. Mountain rings at 340, 620 and 840 m and a skyline at 460 m sit in one `landscape` group. That group alone receives the offset and follows the rider's x and z. `VISTA_NEAR` 340 and `VISTA_FAR` 840.
  - Particles: `particleCount` gives 920 on desktop and 425 on smaller devices (coarse pointer or short screen side under 768).
    - One `THREE.InstancedMesh` streak quad, allocated once: depthTest true, depthWrite false, additive, frustumCulled false.
    - Corridor `corridorU` is a positive modulo over 34, with z = rider.z + u - 24. Height comes from `road.heightAt` at the displaced x and z.
    - Fades: `wrapFade`, `depthFade`, `particleAlpha`.
    - `sideOffset(i, lap)` comes from `hashInts`, so the sideways offset changes at the hidden boundary.
    - Streaks project the previous world position with the previous frame's view-projection of the camera actually rendering, and the current position with the current one. The matrices are captured in `onBeforeRender`, so they are correct for the lens camera too.
    - History resets via `resetHistory()` and `needsHistoryReset` (a jump of more than 34 units).
  - Sky and clouds:
    - The sky dome moved here from main.js, keeping the same gradient and colours, plus a sun glow.
    - Two depth-tested cloud sheets at 150 m and 230 m, lit from the sun, with per-layer transmittance exp(-density * stepLength). `cloudTransmittance` mirrors the shader.
  - Shared sun: one `sunState` holds direction (Vector3), color (Color, default 0xff9a5c), timeOfDay, density, sky colours and fog colour.
    - `setTimeOfDay('default' | 'sunset')` mutates those objects in place and throws on an unknown name.
    - Sky, cloud and particle uniforms hold the same objects by reference.
- **src/main.js** (C1, C8 to C10, C14)
  - Distance readers: score gets `rider.travel - travelBefore` (1 point per metre); `#go-distance` and aggression read `rider.travel`.
  - Atmosphere hookup: an `Atmosphere` is created with the particle count, `update(gameTime, rider, camera)` runs while playing and `follow(rider)` in the menu. `resetHistory()` runs in `restart()` and in `startDying()`.
  - Sun light: `sun.color = sunState.color` (by reference). `sun.target` is added to the scene and `placeSun()` puts the light at target + sunState.direction * |(-60, 35, 80)|. Fog colour is `sunState.fog`. `?tod=sunset` is read once at boot.
  - Lens render path `renderFrame`:
    - At w < 1e-4 it calls `renderer.render(scene, camera)` directly.
    - Otherwise a separate `lensCam` is rebuilt every frame from the saved rider pose. Its fov is widened by the overscan, with the NDC shift written into the projection matrix.
    - The scene renders into a half-float MSAA (4x) target sized overscan x the drawing buffer. A full-screen barrel pass (same formula as `barrelSample`, centred on the anchor's projected position) then does tone mapping and colour space conversion.
    - The rider camera and cockpit transforms are never written. The cockpit is camera-parented, so it stays at its saved world pose. The HTML HUD composites on top, undistorted.
  - `rider.lensEnabled = state === 'playing'` is set each frame.
- **README.md** (S17.1): the line `[Made with ANVIL, an open source software factory.](https://anvil.arananet.net)` (Made with ANVIL, an open source software factory. linked to https://anvil.arananet.net), plus the MengTo/Skills MIT credit, new controls and the new files.
- **scripts/test.sh**: unchanged by this station; the test-writer's wiring stays.
- **runs/wo-gh-1/evidence/**: captures and comparison JSONs (below).

## Criterion table

| Criterion | Status | Evidence |
|---|---|---|
| C1 travel station | RUN | S1.1, S1.2, S1.3, S1.4 pass. S1.3 inspection: the only `+=`/`-=` of `speed * dt` across main, rider, road and atmosphere is `src/rider.js` `this.travel += this.speed * dt` (car.z in src/traffic.js is not touched). Browser: game over showed `#go-distance` 14 for travel 13.8, and restart reset travel. |
| C2 seeded road unchanged | RUN | src/road.js has no diff. S2.1 constants pass; base-ref compare passes with ANVIL_WORK_ORDER_ID=wo-gh-1; determinism section green. |
| C3 vista on one landscape transform | RUN | S3.1 passes. S3.2 manual: cloud-pass-w0.png shows mountain and skyline silhouettes at the horizon, not fogged out (vista materials use fog false). |
| C4 vista loop 140 s | RUN | S4.1, S4.2 pass. |
| C5 depth parallax | RUN | S5.1 passes. |
| C6 lens input | RUN | S6.1 to S6.5 and R6 pinch pass. Browser: 12 wheel notches drove lensTarget to 1; a Minus key in the dying state left lensTarget unchanged. |
| C7 dolly zoom | RUN | S7.1, S7.2, S7.3 pass. Visual: the handlebar holds its size and place in cloud-pass-fisheye.png. |
| C8 barrel pass | RUN | S8.1, S8.2 pass. S8.3: cloud-pass-fisheye.png shows bent road edges and no black or stretched corners. |
| C9 w = 0 unchanged | RUN | S9.1, S9.2 pass. Browser at w = 1: rider camera fov read 74, identical to its value before the lens. S9.3: cloud-pass-w0.png keeps the framing of cloud-pass-baseline.png (cloud-pass-side-by-side.png). |
| C10 HUD undistorted | RUN | Manual: cloud-pass-fisheye.png HUD text is straight, same position and size as at w = 0 (HUD is HTML over the canvas). |
| C11 particle pool | RUN | S11.1 passes. S11.2 measured in the browser (instrumented copy outside the repo): `renderer.info.render.calls` 113 visible vs 112 hidden (exactly +1); depthTest true, depthWrite false; pool 920 at a 1920x1080 screen, 425 at the headless 800x600 default screen. |
| C12 corridor recycling | RUN | S12.1, S12.2, S12.3 pass. |
| C13 wrap reseed and streaks | RUN | S13.1, S13.2 pass. |
| C14 shared sun | RUN | S14.1 test passes. Measured in the browser with sunset: the sky, particle and cloud uniforms are the same object as `sunState.direction`, the light colour is the same object as `sunState.color`, and the DirectionalLight direction equals sunState.direction within 2.2e-16. S14.2 passes. S14.3 partly: cloud-pass-sunset.png shows sky, clouds and particle highlights in the sunset palette; the splat occlusion part is NOT shown (see open items). |
| C15 performance floor | NOT RUN | No GPU browser available; headless Chromium uses SwiftShader (CPU). Relative numbers only, same machine, 1280x720, about 5 s windows: baseline mean 93 ms / p95 178 ms; changed w = 0 mean 126 ms / p95 227 ms; changed w = 1 mean 337 ms / p95 581 ms. These do not measure the 16.7 ms bar. |

## Evidence captures

All captures are in runs/wo-gh-1/evidence/ at seed 12345, 1280x720, about 5.5 s into a run:

- cloud-pass-baseline.png: the current game, from `git archive HEAD` before the change.
- cloud-pass-w0.png
- cloud-pass-fisheye.png: w = 1.
- cloud-pass-sunset.png: `?tod=sunset`.
- cloud-pass-side-by-side.png: all four in a grid.

Comparison notes are in cloud-pass-w0.png.comparison.json, cloud-pass-fisheye.png.comparison.json and cloud-pass-sunset.png.comparison.json. They are evidence, not a verdict. The browser console was clean apart from the existing splat manifest 404 warning and the three.js Clock deprecation warning, which appear in both baseline and changed builds.

## Unmet, unverified or open

1. **C15 not measured on a GPU.** On SwiftShader the w = 0 build costs about 35% more per frame than the baseline: clouds, particles and the extra CPU per-particle update. w = 1 costs about 3.6x, from a 1.46x pixel render target with 4x MSAA plus the post pass. Real GPU timing is needed before claiming the 60 fps floor. Cheaper options exist if it misses: drop MSAA, fewer cloud octaves, or cap the lens target size.
2. **S14.3 splat occlusion not shown.** `src/splats.js` fetches `splats/manifest.json` relative to the page. Under a root static server that is a 404, so no landmark loads and the occlusion was not captured. This is pre-existing and outside the write set (src/splats.js, public/ are frozen).
3. **Light direction behaviour change (intended by R14).** The DirectionalLight target now follows the rider. Before, the target stayed at the world origin, so the light direction drifted as the rider travelled. At z = 0 the direction is identical to before. Further down the road, lighting now stays at the default (-60, 35, 80) direction instead of drifting.
4. **Dolly zoom side effect.** At large w, cockpit parts nearer than the handlebar anchor grow, which is inherent to a rider-locked dolly zoom. The arm shoulder pivots pass behind the near plane (0.1) at w = 1, and the windscreen covers more of the road ahead.
5. **Visual look differs from the baseline at w = 0, by design.** The vista silhouettes partly cover the horizon glow, and the cloud sheets darken the upper sky. Framing is identical. No design/DESIGN.md exists in the repo, so the charter's stated standard could not be checked.
6. **Provisional spec values used as written.** Input gains, the smaller-device rule, fade widths, the vista band (340 to 840 m, inside the spec's 300 to 880) and the sunset preset values (direction (-30, 6, -100), colour 0xff6a2a) are all provisional; spec open items 1 to 7 remain owner decisions.
7. **No phone or touch device check.** Pinch and steering are covered by the headless unit checks only. Touch input was not exercised in a real or emulated touch browser.
{"model": "claude-opus-5-5"}
