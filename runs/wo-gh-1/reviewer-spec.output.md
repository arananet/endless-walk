The spec review passes. The implementation matches all 15 acceptance criteria (C1 to C15) and the delivery requirements (R16 to R18). The review is written to `runs/wo-gh-1/reviewer-spec.review.json`.

**What I checked:**
- I re-ran `sh scripts/test.sh`: it exits 0 with 37 checks, 36 passed and 1 skipped, ending in ALL CHECKS PASSED. The skip is a road comparison against the base commit, which only runs when `ANVIL_WORK_ORDER_ID=wo-gh-1` is set.
- I read the code changes in `src/rider.js`, `src/main.js` and the new `src/atmosphere.js` against each criterion. The formulas, the single travel value, the direct render at w = 0, the separate lens camera, the particle pool, and the sky and particles sharing one sun all match the spec.
- `src/road.js`, the other protected modules, `package.json`, `anvil.json` and `index.html` are unchanged.
- There is no em dash or en dash in any written file, and the README attribution lines are present.

**For the human gate, these are evidence gaps rather than code problems:**
- **C15 performance was not measured.** No GPU browser was available, which the spec allows. On the software renderer the builder used, full fisheye cost about 3.6 times the baseline frame time, so the 60 fps target needs a real GPU measurement before anyone relies on it.
- **One part of the sunset check is missing.** The spec asks for a capture showing a splat landmark in front of the sky. Under the local test server the splat landmarks fail to load (404), so that part wasn't captured. Fixing it would touch files outside this order's allowed set.
- **The lens width survives a restart.** The wheel and key input is disabled outside play, but the current width carries over the wipeout and into the next run. The spec allows this; the owner may still want it reset on restart.
{"model": "claude-opus-5-5"}
