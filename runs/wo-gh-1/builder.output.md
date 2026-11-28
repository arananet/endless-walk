# Builder report: wo-gh-1, cloud-pass-ride-feel (loopback 1)

Spec: .openspec/specs/cloud-pass-ride-feel/spec.md. The project-convention flat file .openspec/specs/cloud-pass-ride-feel.spec.yaml carries the same content. This station edited neither spec file. Slug: cloud-pass-ride-feel. Tests: tests/cloud-pass-checks.mjs, from the test-writer; this station did not edit it. The techniques and checks are adapted from MengTo/Skills (MIT License), and every ported formula carries a code comment crediting MengTo/Skills (MIT).

This loopback builds on the run 46116540211 implementation already on the branch. The T1 to T3 numbers are unchanged:
- vista loop: period 140 s, x = 1.2 * (1 - cos a), z = 12 * sin a
- lens: spread = 1 + 0.72 * w, curve = 0.30 * w * w
- particles: corridor 34, pool 920 on desktop and 425 on smaller devices

Only the loopback scope L1 to L4 changed. Nothing was created under design/ (decision 0002).

## Result

- `sh scripts/test.sh`: exit 0, `cloud-pass checks: 48 total, 47 passed, 0 failed, 1 skipped`, `ALL CHECKS PASSED`.
  - The skip is the S2.1 base-ref compare, which runs only when `ANVIL_WORK_ORDER_ID=wo-gh-1` is set.
- `ANVIL_WORK_ORDER_ID=wo-gh-1 sh scripts/test.sh`: exit 0, `cloud-pass checks: 48 total, 48 passed, 0 failed, 0 skipped`, `ALL CHECKS PASSED`.
  - The checkout was a shallow clone with no main ref. S2.1 failed with "no base ref found" until I ran `git fetch --depth=50 origin main:refs/remotes/origin/main`, which is read-only to the tree.
  - `src/road.js` has no diff.
- `node --check src/main.js`, `node --check src/road.js`, `node --check src/rider.js`, `node --check src/atmosphere.js`: all ok.
- Exact test count from the suite run: 48 checks (47 passed + 1 skipped without the order id; 48 passed with it).
- No test was edited, skipped or deleted.

## What changed (file, loopback item, scenario)

- **src/rider.js** (L2, L3: S8.4; L4: S6.6)
  - New export `LENS_PASS_FRAG`, the final-pass fragment shader.
    - It sits beside `barrelSample()` and carries the one GLSL barrel line `vec2 s = center + d * (1.0 + curve * r2) / (1.0 + curve);`.
    - The comment states that this module is the single source of the barrel formula.
  - Lens reset: a `Digit0` or `Numpad0` keydown sets `lensTarget = 0`, but only while `lensEnabled` (that is, while playing).
    - w then eases to 0 with the existing tau of 0.15 s.
    - Once w is below 1e-4, main.js renders `renderer.render(scene, camera)` directly.
- **src/main.js** (L3: S8.4)
  - The lens pass now uses `fragmentShader: LENS_PASS_FRAG`, imported from ./rider.js.
  - Its own copy of the shader text was removed. No file in src/ other than rider.js contains `(1.0 + curve * r2)`.
- **src/atmosphere.js** (L4: S13.3)
  - New pure export `streakLength(prevNdc, curNdc, reducedMotion)`: 0 when reduced motion is on, otherwise the NDC distance.
  - `Atmosphere` reads `matchMedia('(prefers-reduced-motion: reduce)')` at construction and listens for its `change` event, using `addEventListener` with an `addListener` fallback.
    - `setReducedMotion` updates `this.reducedMotion` and a new particle uniform `streakGain` (0 or 1).
    - The vertex shader multiplies streak length by `streakGain`, so under reduced motion particles draw at their current position only.
    - Pool size, corridor, fades and the sun highlight are unchanged.
  - L1 (S11.2, S11.3) needed no source change. The particle material already had depthTest true and depthWrite false. The test-writer's new material-level check and the mutation probes now kill survivor S11.2.
- **index.html** (L4: S19.1, S19.2, R19)
  - `#hint` text: `... &middot; Minus/wheel down widens fisheye, Equal/wheel up narrows, 0 resets &middot; P pause`.
  - `#hint` CSS: `white-space: normal; width: max-content; max-width: calc(100vw - 24px); box-sizing: border-box; text-align: center`. It keeps 12px and pointer-events none.
    - `width: max-content` is needed because with `left: 50%` the shrink-to-fit width would otherwise be capped at 50vw.
  - Start card `.keys`, Desktop line, gains: `Minus or wheel down widens the fisheye, Equal/plus or wheel up narrows it, 0 resets it.`
  - Start card `.keys`, Mobile line, gains: `Lens: pinch two fingers together to widen the fisheye and apart to narrow it.`
  - The existing steer, punch, hits and near-miss copy is kept word for word.
- **README.md** (L4: S17.1)
  - The lens bullet now reads `Minus or wheel down widens the fisheye, Equal/plus or wheel up narrows it.` plus `0 resets the lens`.
  - The mobile bullet gains `pinch two fingers together to widen the fisheye and apart to narrow it`.
  - The old wording `widen or narrow the fisheye lens` is gone.
  - The ANVIL attribution line is unchanged: `[Made with ANVIL, an open source software factory.](https://anvil.arananet.net)`, that is, Made with ANVIL, an open source software factory. linked to https://anvil.arananet.net. The MengTo/Skills MIT credit is also unchanged.
- **brain/decisions/0001-cloud-pass-lens-and-shared-sun.md** (new; L3: S20.1)
  - Status accepted, names wo-gh-1, and cites 0002 only for its numbering.
  - It has Context, Decision and Consequences sections covering:
    - (a) the lensPose NDC shift
    - (b) the separate lens camera, the half-float 4x MSAA overscan target capped at 4096 px, and the final pass doing tone mapping and colour space, at the cost of a second render while w > 0
    - (c) sunState as a shared mutable module object, and the setTimeOfDay('default') caveat for a second Atmosphere or later tests
    - (d) the sky dome moving from main.js into atmosphere.js
    - (e) LENS_PASS_FRAG beside barrelSample as the one barrel source
- **runs/wo-gh-1/evidence/**: new captures, listed below.

## Mutation probes (run inside the suite)

- `S8.4 mutation probe`: PASS. Changing the line in LENS_PASS_FRAG to `(1.0 + 2.0 * curve * r2)` (CLOUD_PASS_SRC_DIR copy) exits non-zero with `FAIL S8.4 one barrel source`.
- `S11.3 mutation probes`: PASS.
  - Changing the particle material to depthWrite true, or to depthTest false, fails `S11.2 particle material`.
  - Changing the sky, cloud and vista materials to depthWrite true leaves `S11.2 particle material` passing. This kills survivor S11.2 (L1).

## Criterion table

| Criterion | Status | Evidence |
|---|---|---|
| C1 travel station | RUN | S1.1 to S1.4 pass. S1.3 inspection was unchanged by this loopback: the only advance is `this.travel += this.speed * dt` in src/rider.js. |
| C2 seeded road unchanged | RUN | src/road.js has no diff. S2.1 constants pass, the base-ref compare passes with ANVIL_WORK_ORDER_ID=wo-gh-1 against origin/main, and the determinism section is green. |
| C3 vista on one landscape transform | RUN | S3.1 passes. S3.2: cloud-pass-w0.png (prior run, code path unchanged). |
| C4 vista loop 140 s | RUN | S4.1, S4.2 pass. |
| C5 depth parallax | RUN | S5.1 passes. |
| C6 lens input | RUN | S6.1 to S6.5, the R6 pinch check and the new S6.6 reset check pass. Browser at 360x640: 7 Minus presses widened the lens (cloud-pass-lens-widened-360.png), then Digit0 returned it to the normal view (cloud-pass-lens-reset-360.png). |
| C7 dolly zoom | RUN | S7.1 to S7.3 pass. |
| C8 barrel pass | RUN | S8.1, S8.2, S8.4 and the S8.4 mutation probe pass. The final-pass GLSL is now the tested LENS_PASS_FRAG. S8.3: cloud-pass-fisheye.png (prior run) and cloud-pass-lens-widened-360.png show bent road edges and filled corners. |
| C9 w = 0 unchanged | RUN | S9.1, S9.2 pass. The direct render path is asserted by S6.6. cloud-pass-lens-reset-360.png shows the normal framing after reset. |
| C10 HUD undistorted | RUN | Manual: in cloud-pass-lens-widened-360.png the HUD and #hint text are straight while the scene bends. |
| C11 particle pool | RUN | S11.1, the new S11.2 particle material check and S11.3 probes pass. The S11.2 draw-call measurement (+1 call) is from the prior run and the draw path is unchanged; it was not re-measured this loopback. |
| C12 corridor recycling | RUN | S12.1 to S12.3 pass. |
| C13 wrap reseed and streaks | RUN | S13.1, S13.2 and the new S13.3 reduced motion check pass. Browser, same seed and lens: cloud-pass-reduced-motion.png (emulated prefers-reduced-motion: reduce) shows particles as dots; cloud-pass-full-motion.png shows streaks. A mid-run media change to reduce was confirmed through `matchMedia(...).matches` true. The node check covers the change listener. |
| C14 shared sun | RUN | S14.1, S14.2 pass. S14.3 partly: cloud-pass-sunset.png (prior run). Splat occlusion is still not shown (open item 3). |
| C15 performance floor | NOT RUN | No GPU browser here; headless Chrome uses SwiftShader. The prior run's relative SwiftShader numbers stand. This loopback adds one uniform multiply per particle vertex and no draw calls. |

Loopback scenarios: S6.6 RUN, S8.4 RUN, S11.2/S11.3 RUN, S13.3 RUN, S17.1 RUN, S19.1 RUN, S19.2 RUN, S19.3 RUN (below), S20.1 RUN.

## Evidence captures (runs/wo-gh-1/evidence/)

New this loopback, from headless Chrome over CDP, seed 7, served by `python3 -m http.server`:
- cloud-pass-start-360.png: start card at 360x640 with the new keys copy and the Ride button visible.
- cloud-pass-hint-360.png: play at 360x640, #hint fully inside the viewport.
  - Measured `document.documentElement.scrollWidth` = 360.
  - #hint box left 12 to right 348, height 54 px, 3 lines, font-size 12px.
  - At 768 px: scrollWidth 768, 2 lines. At 1920 px: scrollWidth 1920, 1 line.
- cloud-pass-lens-widened-360.png: lens after 7 Minus presses.
- cloud-pass-lens-reset-360.png: after Digit0.
- cloud-pass-reduced-motion.png and cloud-pass-full-motion.png: 960x540 at the same lens, with reduced motion on and off.

From the prior run (code path unchanged): cloud-pass-baseline.png, cloud-pass-w0.png, cloud-pass-fisheye.png, cloud-pass-sunset.png, cloud-pass-side-by-side.png, plus their .comparison.json notes.

Console: the only messages were the existing splat manifest 404 warning and the three.js Clock deprecation warning; no exceptions.

## Unmet, unverified or open

1. **C15 not measured on a GPU**, as in the prior run.
2. **The S11.2 draw-call count was not re-measured** this loopback. The draw path is unchanged.
3. **S14.3 splat occlusion not shown.** `splats/manifest.json` returns 404 under a root static server. This is pre-existing and src/splats.js and public/ are outside the write set.
4. **No touch reset.** On touch devices, w returns to 0 only by pinching apart. Spec open item 8 asks the owner whether a touch reset is wanted. Touch and pinch were not exercised on a real or emulated touch device.
5. **The 360 px HUD clips on the right.** The "New run" button and seed box run past the right edge in the 360 px captures, though scrollWidth stays 360. This predates this loopback, is outside the L4 scope, and was not changed.
6. **Provisional spec values** (spec open items 1 to 9) remain owner decisions. These include the Digit0/Numpad0 reset key and the 3-line #hint floor.
{"model": "claude-opus-5-5"}
