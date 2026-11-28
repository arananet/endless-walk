# test-writer output: wo-gh-1 (loopback 1)

File changed: `tests/cloud-pass-checks.mjs` (plain node, no dependencies, same harness). No src, README, index.html or brain file was touched.

## Baseline and delta
- Baseline (before this station): `node tests/cloud-pass-checks.mjs` gave 37 total, 36 passed, 0 failed, 1 skipped (S2.1 run-scoped skip). `sh scripts/test.sh` ended ALL CHECKS PASSED.
- Added: 11 checks. Edited: 0 existing checks (none weakened, skipped or deleted). The harness gained recording three stubs (ShaderMaterial, RawShaderMaterial, MeshBasicMaterial with three.js default depthTest/depthWrite true, and InstancedMesh recording geometry, material and count). All 37 prior checks still pass with them.
- Now: 48 total, 39 passed, 8 failed, 1 skipped. `sh scripts/test.sh` exits 1 at the cloud pass step, as expected before the build. `node --check` passes for src/main.js, src/road.js, src/rider.js and src/atmosphere.js.

## Scenario to test map (new checks)
| Scenario | Check name prefix | Now | Fails because |
| --- | --- | --- | --- |
| S6.6 | `S6.6 lens reset` | FAIL | Digit0 does not reset lensTarget |
| S8.4 | `S8.4 one barrel source` | FAIL | rider.js exports no LENS_PASS_FRAG |
| S8.4 probe | `S8.4 mutation probe` | FAIL | no barrel line in rider.js to mutate (child run with `(1.0 + 2.0 * curve * r2)` must FAIL S8.4) |
| S11.2 | `S11.2 particle material` | PASS | already correct; now reads flags off the pool InstancedMesh material (count == pool size) built by a real Atmosphere |
| S11.3 | `S11.3 mutation probes` | PASS | particle depthWrite true and depthTest false each FAIL S11.2 in a child run; sky, cloud and vista materials forced to depthWrite true leave S11.2 PASS (kills survivor L1) |
| S13.3 | `S13.3 reduced motion` | FAIL | atmosphere.js exports no streakLength |
| S17.1 (amended) | `S17.1 README lens copy` | FAIL | direction sentence missing, old wording present |
| S19.1 | `S19.1 in-game lens copy` | FAIL | #hint and .keys lack the lens copy |
| S19.2 | `S19.2 existing copy kept` | PASS | guards existing copy (regression guard) |
| R19 layout | `R19 hint layout` | FAIL | #hint is white-space nowrap, no max-width calc(100vw - 24px) |
| S20.1 | `S20.1 decision record` | FAIL | brain/decisions/0001-cloud-pass-lens-and-shared-sun.md missing |

The existing checks (S1.1 to S18.1, unchanged) still cover the other scenarios. The old text-search `S11.2 particle pool (inspection part)` is kept unchanged. The new material check is the one that kills the survivor.

## Contract added for the builder (documented in the test header)
- rider.js: `LENS_PASS_FRAG` string export holding `vec2 s = center + d * (1.0 + curve * r2) / (1.0 + curve);` exactly once, with `uniform ... center` and `uniform ... curve`. The Digit0 and Numpad0 keydowns set lensTarget 0 only while lensEnabled.
- main.js: `import { ..., LENS_PASS_FRAG } from './rider.js'`, `fragmentShader: LENS_PASS_FRAG`, and no `(1.0 + curve * r2)` of its own. Only rider.js may contain that expression in src/. The direct path stays `if (w < LENS_EPSILON) { renderer.render(scene, camera);`.
- atmosphere.js: `streakLength(prevNdc, curNdc, reducedMotion)` export (0 when reduced, else the NDC distance). The Atmosphere instance has `reducedMotion` (read from `matchMedia('(prefers-reduced-motion: reduce)')` at construction and updated on its `change` event; `addEventListener('change')` or `addListener` both work) and a `streakLength(prev, cur)` method that uses that flag. The S11.3 probe finds the particle material as the last `new THREE.ShaderMaterial(` call before `new THREE.InstancedMesh(`.

## Feasibility
A scratch implementation in a temp dir (CLOUD_PASS_SRC_DIR, never written to the repo) passed every src-side new check, including the S8.4 probe. Only the root-file checks (S17.1, S19.1, R19 layout, S20.1) stayed red, and the builder writes those files.

## Not covered by a check
- GPU-side streak suppression under reduced motion. Node cannot see the shader. S13.3 proves the rule, the preference read and the change event wiring on the instance. That the particle shader honours the flag needs a browser check named in the builder report.
- Unchanged manual or capture scenarios: S3.2, S8.3, S9.3, S10.1, S14.3, S19.3 (captures and scrollWidth), the S11.2 draw call count, and S15.1.
- Run-evidence scoping: no new check asserts a fact about this order's diff, so none needs the ANVIL_WORK_ORDER_ID guard.
{"model": "claude-opus-5-5"}
