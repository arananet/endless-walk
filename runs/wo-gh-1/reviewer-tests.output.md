My verdict is **changes_requested**. The suite passes, but two of its checks would stay green even if the code they guard were broken. The review is in `runs/wo-gh-1/reviewer-tests.review.json`.

**What I re-ran:**
- `sh scripts/test.sh` passes: 37 checks, 36 passed, 0 failed, 1 skipped. The skip is the road-generation comparison against the base branch, which only runs when `ANVIL_WORK_ORDER_ID=wo-gh-1` is set; with it set, all 37 pass.
- `node --check` passes for `src/main.js`, `src/road.js`, `src/rider.js` and `src/atmosphere.js`.
- The 37 matches the count in the builder and test-writer reports.

**What holds up:**
- Every check is named after the spec scenario it proves, and all the scenarios the spec requires to be automated are covered.
- C10 (undistorted HUD) and C15 (60 fps floor) have no automated test, which the spec allows. The builder report lists them as a manual check and NOT RUN.
- I made small deliberate breaks to a copy of `src` to see whether the checks catch them. Most did: the corridor modulo, the depth fade, the history-reset threshold, the particle pool size, the wrap reseed, the lens spread and curve values, and the vista period all turned the suite red.

**Changes requested:**
1. **Particle depth settings (C11):** the check searches all of `src/atmosphere.js` for `depthWrite: false` and `depthTest: true`. The sky and cloud materials contain the same keys, so setting the particle material (`src/atmosphere.js:438-439`) to `depthWrite: true` or `depthTest: false` leaves the suite green. The check should read the flags from the particle material itself.
2. **Fisheye shader (C8):** nothing tests the shader formula that actually draws the final pass (`src/main.js:68`). Changing it leaves the suite green. A check should confirm the shader carries the spec's formula.

**Weaker checks:**
- The shared-sun check does not test the spec's requirement that the sky, the particles and the scene light end up with the same sun direction within 1e-9. The builder measured that in the browser.
- The streak-reset check does not test that every streak has zero length on the next frame.
- `scripts/test.sh` scans only for em dashes. The en-dash ban is still enforced, by one of the new checks.

None of this needs an owner ruling; the builder can fix all of it within the work order.
{"model": "claude-opus-5-5"}
