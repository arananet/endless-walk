I added 11 checks for the loopback findings to `tests/cloud-pass-checks.mjs`. Eight fail now because the behaviour they test isn't built yet, so `sh scripts/test.sh` exits 1 at the cloud pass step, as expected before the build. All four `node --check` commands pass.

**Counts:** before my change the suite had 37 checks (36 passed, 1 skipped); now it has 48 (39 passed, 8 failed, 1 skipped). The skip is S2.1, which only runs when `ANVIL_WORK_ORDER_ID` names this order. I didn't edit, skip or delete any existing check. The old text-search S11.2 check is still there unchanged.

**Harness change:** the three.js stubs now record what the code builds. Materials keep their settings on top of the three.js defaults, and each `InstancedMesh` keeps its material and count. That lets S11.2 read the depth flags straight off the particle material of a real `Atmosphere`. All 37 earlier checks still pass with the new stubs.

| Scenario | Check | Now |
|---|---|---|
| S6.6 | `S6.6 lens reset` (Digit0/Numpad0 work only while playing; w eases from 0.7 to below 1e-4 in 1.5 s; then the direct render path) | FAIL: Digit0 doesn't reset the lens |
| S8.4 | `S8.4 one barrel source` (`LENS_PASS_FRAG` has the GLSL line exactly once, `main.js` imports it, no other file has the formula, `barrelSample` matches an independent calculation) | FAIL: no `LENS_PASS_FRAG` export |
| S8.4 | `S8.4 mutation probe` (a copy of src with `(1.0 + 2.0 * curve * r2)` must fail S8.4) | FAIL: no barrel line yet to mutate |
| S11.2 | `S11.2 particle material` (the pool mesh's material has depthTest true and depthWrite false) | PASS: the code is already correct; this check just can't be fooled now |
| S11.3 | `S11.3 mutation probes` | PASS: setting depthWrite true or depthTest false on the particle material each make S11.2 fail; changing the sky, cloud and vista materials leaves it passing (fixes L1) |
| S13.3 | `S13.3 reduced motion` (streak is 0 when reduced, 0.05 otherwise; preference read at start; change event flips it) | FAIL: no `streakLength` export |
| S17.1 | `S17.1 README lens copy` (new sentences present, old wording gone) | FAIL |
| S19.1 | `S19.1 in-game lens copy` (exact #hint text, plus the Desktop and Mobile lines) | FAIL |
| S19.2 | `S19.2 existing copy kept` | PASS: guards the current copy |
| R19 | `R19 hint layout` (12px, pointer-events none, white-space normal, max-width calc(100vw - 24px)) | FAIL: #hint is still nowrap |
| S20.1 | `S20.1 decision record` | FAIL: file doesn't exist yet |

**Names the builder has to match** (also written in the test file's header):
- **`src/rider.js`:** export `LENS_PASS_FRAG`. Digit0 and Numpad0 reset the lens only while lens input is enabled.
- **`src/main.js`:** import `LENS_PASS_FRAG` from `./rider.js` and use it as `fragmentShader: LENS_PASS_FRAG`.
- **`src/atmosphere.js`:** export `streakLength(prevNdc, curNdc, reducedMotion)`. Give `Atmosphere` a `reducedMotion` flag and a `streakLength(prev, cur)` method. The S11.3 probe finds the particle material as the last `new THREE.ShaderMaterial(` call before `new THREE.InstancedMesh(`.

**Can it be met:** I ran the suite against a rough implementation in a temp folder, not in the repo. Every check that reads `src/` passed, including the S8.4 probe. The only ones still failing read README.md, index.html and the decision record, which the builder writes.

**Not covered:**
- Node can't see the GPU, so no check proves the particle shader actually draws zero-length streaks under reduced motion. That needs a browser check in the builder report.
- The capture and manual items are unchanged: S3.2, S8.3, S9.3, S10.1, S14.3, S19.3, the S11.2 draw-call count and S15.1.
- No new check is about this run's own diff, so none needs the `ANVIL_WORK_ORDER_ID` guard.

The handoff note with the same map is in `runs/wo-gh-1/test-writer.output.md`. Neither file contains an em or en dash.