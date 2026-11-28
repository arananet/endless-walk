I passed the architecture review. The review is written to `runs/wo-gh-1/reviewer-architecture.review.json`.

**What the loopback asked for (L3) is done:**
- **One home for the barrel formula:** `src/rider.js` now holds both versions, the JS one (`barrelSample()`) and the shader one (`LENS_PASS_FRAG`, the final-pass fragment shader that bends the image). `src/main.js` imports the shader and no longer has its own copy. JS and shader code can't share source without a build step, which the guardrails forbid. So keeping both side by side, with a test that checks both against one reference and fails if the shader line is changed, is the right fix.
- **Decision record:** `brain/decisions/0001-cloud-pass-lens-and-shared-sun.md` covers the lens camera setup, the extra render while the fisheye is on, the shared sun state, moving the sky dome into `src/atmosphere.js`, and the single barrel source. Each choice has its context, the decision and what it makes harder. The numbering matches the work order: 0001 for this record, 0002 for the owner ruling.

**Structure and guardrails:**
- The rider module still owns the camera. The lens camera is rebuilt from the rider's saved pose every frame and never changes the rider's own camera.
- Reduced motion is handled inside `Atmosphere` through one shader setting that flips when the OS setting changes.
- `road.js`, `traffic.js`, `physics.js` and `package.json` are unchanged, with no new dependencies and no build step. Nothing was created under `design/`.
- I ran `sh scripts/test.sh` myself: all checks passed (48 cloud-pass checks: 47 passed, 1 skipped, 0 failed), and the em dash scan is clean.

**Two minor notes, neither blocking:**
- `Atmosphere.streakLength()` is never called while the game runs; the shader setting does the real work. It only mirrors the shader for tests, and could be removed later to keep the class smaller.
- The shared sun state is one object that everything changes in place. A second `Atmosphere`, or a later test in the same process, would see the last time-of-day setting unless it resets it first. Decision 0001 records this risk.
{"model": "claude-opus-5-5"}
