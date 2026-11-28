I wrote `tests/cloud-pass-checks.mjs` and wired it into `scripts/test.sh`. All the new behaviour checks fail now because the feature isn't built yet. A throwaway reference implementation shows the checks can all pass.

**Baseline and results**
- **Before my change:** the project had no test files; `sh scripts/test.sh` only ran syntax, JSON, determinism, road-contract and em dash checks.
- **Added:** one file with 37 checks, plain node, no dependencies, MengTo/Skills (MIT) credited in the header. No existing check was weakened, skipped or deleted.
- **`sh scripts/test.sh`:** exits 1 at the new section, which prints `cloud-pass checks: 37 total, 3 passed, 33 failed, 1 skipped`. The 3 that pass check things that must already stay true: road constants, one-finger steering, and the script wiring itself.
- **Other check commands:** `node --check` passes for `src/main.js`, `src/road.js` and `src/rider.js`, and fails for `src/atmosphere.js` because the file doesn't exist yet.
- **Failing for the right reason:** the messages are things like "does not export function lensPose", "rider.travel is not a number" and "src/atmosphere.js missing". Nothing crashes on an import error.
- **Reference run:** I wrote a small implementation of the contract in a temp copy of `src/` and ran the checks against it: 33 passed. The 3 left were the repo-level ones (README, `scripts/test.sh` wiring, the missing `src/atmosphere.js`), which the temp copy doesn't cover. The temp copy was deleted, nothing was added to the repo.

**How the tests load the game code.** Node can't import `three` from the page's CDN importmap. The test file therefore swaps `three` and Spark for a stand-in module, so the real `src/atmosphere.js`, `src/rider.js` and `src/road.js` load and run in node. A real `Rider` is built with a fake canvas and window, so the input and travel tests go through its actual event listeners.

**What the builder has to match.** The names the tests expect are listed at the top of the test file:
- **`src/atmosphere.js`:** `vistaOffset`, `VISTA_PERIOD = 140` written literally, `particleCount`, `corridorU`, the fade functions, `sideOffset`, `cloudTransmittance`, and `sunState`, which `setTimeOfDay` must change in place.
- **`src/rider.js`:** `lensPose`, `lensSpread`, `lensCurve`, `easeLens`, `barrelSample`, `lensOverscan` and `COCKPIT_ANCHOR`; on the rider object, `travel` (with `z` equal to minus `travel`), `lensTarget` and `lensEnabled`.

**Spec gap the builder must handle.** S7.2 requires the handlebar point to stay at the same spot on screen within 1e-6 as `w` changes. Because that point sits below the screen centre, the camera move and FOV change in R7 alone don't do that: its screen height moves from about -0.72 to -0.42 at full fisheye. So `lensPose` must also return a screen offset (`shift`) that cancels the move. This doesn't affect what the player sees when `w` is 0.

**Scenario to test map** (tests are named by scenario id)

| Scenario | Test |
|---|---|
| S1.1 | travel station; travel readers in `main.js` |
| S1.2 | distance score from travel deltas |
| S1.3 | only one `+=`/`-=` of `speed * dt` across the four modules |
| S1.4 | restart resets travel |
| S2.1 | road constants; chunk code unchanged against the base ref (only runs when `ANVIL_WORK_ORDER_ID=wo-gh-1`; passes when set) |
| S3.1 | vista offset at t = 35 and only `atmosphere.js` applies it |
| S4.1, S4.2 | vista loop smooth across the 140 s join; offsets at t = 0, 35, 70, 105 |
| S5.1 | depth parallax ratio |
| S6.1 to S6.5 | wheel and key clamping, easing at 30/60/144 Hz, modified wheel left alone, one-finger steering, input ignored outside play; plus an extra pinch check for R6 |
| S7.1 to S7.3 | handlebar size, spread and screen anchor, high-FOV safety |
| S8.1, S8.2 | curve values and corner coverage, sample at the centre |
| S9.1, S9.2 | `w = 0` returns the rider's pose unchanged; no error builds up |
| S11.1 | 920 and 425 particles, including the 767/768 boundary and touch pointer |
| S11.2 | source check part only |
| S12.1 to S12.3 | wrap-around and fades |
| S13.1, S13.2 | new offset per lap; history reset on jumps and restart |
| S14.1, S14.2 | shared sun state; cloud transmittance |
| S16.1 | `scripts/test.sh` wiring and scan list |
| S16.2 | a copy of `src` with the period set to 139 makes the checks exit non-zero |
| S17.1 | README credit lines |
| S18.1 | no dependencies, no bundler, no em or en dash in the write set |

**Not covered by automated tests** (screenshots or measurements for the builder report):
- **Screenshots:** S3.2, S8.3, S9.3, S10.1, S14.3.
- **Draw-call count:** the "exactly one draw call" part of S11.2.
- **Frame-time measurement:** S15.1.
- **Code inspection only:** in S14.1, `main.js` is only checked for references to `sunState`, `?tod` and `setTimeOfDay`, because `main.js` can't be imported in node. The light-direction value itself isn't verified. Same for S6.5, where the test only checks that `main.js` sets `lensEnabled`.

**Changes to `scripts/test.sh`**
- A new section runs `node tests/cloud-pass-checks.mjs`.
- Both cloud-pass spec files and `tests` are added to the em dash scan list.
- The scan now also covers `.mjs` files.

The packet mentions `tests/test_run_evidence_scoping.py`, but that file doesn't exist in this repo. The one run-specific check (S2.1 base-ref compare) follows its rule by hand.
{"model": "claude-opus-5-5"}
